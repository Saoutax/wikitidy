import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import type { AstChild } from '../../utils/ast.js';
import { countTrailingNewlines, isAsciiWhitespaceOnly } from '../../utils/ast.js';
import { readBlankLineCountOption, readBooleanOption } from '../../utils/options.js';

const RULE_ID = 'style/heading-blank-lines';

/** 标题前后允许配置的空行数（0 或 1）。 */
export type BlankLineCount = 0 | 1;

/** `style/heading-blank-lines` 规则的配置选项。 */
export interface HeadingBlankLinesOptions {
    /** 标题前期望保留的空行数，默认为 `1`。 */
    readonly before?: BlankLineCount;
    /** 标题后期望保留的空行数，默认为 `0`。 */
    readonly after?: BlankLineCount;
    /** 相邻两个标题之间是否豁免空行调整，默认为 `true`。 */
    readonly allowConsecutive?: boolean;
}

interface ResolvedOptions {
    readonly before: BlankLineCount;
    readonly after: BlankLineCount;
    readonly allowConsecutive: boolean;
}

const parseOptions = (options: RuleOptions): ResolvedOptions => ({
    before: readBlankLineCountOption(options.before, 'before', RULE_ID, 1),
    after: readBlankLineCountOption(options.after, 'after', RULE_ID, 0),
    allowConsecutive: readBooleanOption(
        options.allowConsecutive,
        'allowConsecutive',
        RULE_ID,
        true,
    ),
});

const isNewlinesOnly = (text: string): boolean => /^\n+$/u.test(text);

/** 匹配剥离末尾连续换行后，以独立水平空白行结尾的文本（如受保护的空格行）。 */
const TRAILING_HORIZONTAL_BLANK_LINE = /(?:^|\n)[ \t]+$/u;

/**
 * 判断 `heading-trail` 中是否包含换行后的非换行内容（如以空格开头的受保护空白行）。
 */
const hasProtectedBlankLineInTrail = (heading: Token): boolean => {
    const trail = heading.lastChild;
    if (trail === undefined || trail.type === 'text' || trail.childNodes.length === 0) {
        return false;
    }
    const trailText = trail.toString();
    const nlIndex = trailText.indexOf('\n');
    return nlIndex !== -1 && !isNewlinesOnly(trailText.slice(nlIndex));
};

/**
 * 统计 `heading-trail` 节点末尾的纯换行个数。
 *
 * `wikiparser-node` 在标题后存在空行时，会将部分换行纳入 `heading-trail`，
 * 因此统计标题后总换行数时必须同时计入 `heading-trail` 末尾与 `nextSibling` 开头。
 */
const countTrailTrailingNewlines = (heading: Token): number => {
    const trail = heading.lastChild;
    if (trail === undefined || trail.type === 'text') {
        return 0;
    }
    const last = trail.lastChild;
    return last?.type === 'text' ? countTrailingNewlines(last.data) : 0;
};

/** 清除 `heading-trail` 末尾的纯换行，使其统一交由 `nextSibling` 管理。 */
const stripTrailTrailingNewlines = (heading: Token): void => {
    const trail = heading.lastChild;
    if (trail === undefined || trail.type === 'text') {
        return;
    }
    const last = trail.lastChild;
    if (last?.type === 'text') {
        const stripped = last.data.replace(/\n+$/u, '');
        if (stripped !== last.data) {
            last.replaceData(stripped);
        }
    }
};

const adjustBefore = (heading: Token, opts: ResolvedOptions): boolean => {
    const prev = heading.previousSibling;
    if (prev?.type !== 'text') {
        return false;
    }
    // 文档开头（BOF）前仅存在空白时，保持原样以免误删有意留白。
    if (prev.previousSibling === undefined && isAsciiWhitespaceOnly(prev.data)) {
        return false;
    }

    const prevSibling = prev.previousSibling;
    const isBetweenHeadings = prevSibling?.is('heading') === true && isNewlinesOnly(prev.data);
    if (isBetweenHeadings) {
        if (opts.allowConsecutive || hasProtectedBlankLineInTrail(prevSibling)) {
            return false;
        }
        // 相邻标题间同时受前标题的 after 与本标题的 before 约束，空行数取 max(before, after)（对应换行数加 1）。
        const trailNewlines = countTrailTrailingNewlines(prevSibling);
        const totalNewlines = trailNewlines + prev.data.length;
        const targetTotal = Math.max(opts.before, opts.after) + 1;
        if (totalNewlines === targetTotal) {
            return false;
        }
        stripTrailTrailingNewlines(prevSibling);
        prev.replaceData('\n'.repeat(targetTotal));
        return true;
    }

    const existingNewlines = countTrailingNewlines(prev.data);
    if (existingNewlines === 0) {
        return false;
    }

    const prefix = prev.data.slice(0, prev.data.length - existingNewlines);
    if (TRAILING_HORIZONTAL_BLANK_LINE.test(prefix)) {
        return false;
    }

    const targetNewlines = opts.before + 1;
    if (existingNewlines === targetNewlines) {
        return false;
    }

    const next = prefix + '\n'.repeat(targetNewlines);
    prev.replaceData(next);
    return true;
};

/**
 * 判断从 `startNode` 直至父节点末尾是否仅包含空白文本、分类或文末元数据节点。
 *
 * 当章节标题位于正文最末尾、其后仅剩页面末尾的分类/跨语言链接块时，
 * 跳过标题后空行调整，避免破坏分类区留白或与 `style/trailing-categories` 冲突。
 */
const isTrailingMetadataOnly = (
    startNode: AstChild,
    trailingMetadataNodes?: ReadonlySet<Token>,
): boolean => {
    for (let cur: AstChild | undefined = startNode; cur !== undefined; cur = cur.nextSibling) {
        if (cur.type === 'text') {
            if (!isAsciiWhitespaceOnly(cur.data)) {
                return false;
            }
            continue;
        }
        if (cur.is('category') || trailingMetadataNodes?.has(cur) === true) {
            continue;
        }
        return false;
    }
    return true;
};

const adjustAfter = (
    heading: Token,
    opts: ResolvedOptions,
    trailingMetadataNodes?: ReadonlySet<Token>,
): boolean => {
    const nextNode = heading.nextSibling;
    if (nextNode?.type !== 'text') {
        return false;
    }
    // 文档末尾（EOF）前仅存在空白或文末分类/跨语言链接块时，保持原样。
    if (isTrailingMetadataOnly(nextNode, trailingMetadataNodes)) {
        return false;
    }

    // 紧邻下一个标题的纯换行节点统一由下一个标题的 `adjustBefore` 处理，避免重复或冲突改写。
    if (nextNode.nextSibling?.is('heading') === true && isNewlinesOnly(nextNode.data)) {
        return false;
    }
    if (hasProtectedBlankLineInTrail(heading)) {
        return false;
    }

    const trailNewlines = countTrailTrailingNewlines(heading);
    const match = /^\n*/u.exec(nextNode.data);
    const nextNewlines = match === null ? 0 : match[0].length;
    const totalNewlines = trailNewlines + nextNewlines;
    if (totalNewlines === 0) {
        return false;
    }

    const targetTotal = opts.after + 1;
    if (totalNewlines === targetTotal) {
        return false;
    }

    stripTrailTrailingNewlines(heading);
    const next = '\n'.repeat(targetTotal) + nextNode.data.slice(nextNewlines);
    nextNode.replaceData(next);
    return true;
};

/**
 * 规范化顶层章节标题前后的空行数量。
 *
 * **安全边界（`safe`）**：
 * - 仅作用于直接位于根节点下的 `heading` 节点，跳过文档首尾、非文本相邻节点以及模板/表格内部；
 * - 默认在标题前保留 1 个空行、标题后不留空行，并对连续相邻标题豁免空行插入
 *   （`allowConsecutive: false` 时，连续标题间的空行数取 `max(before, after)` 的折中语义）；
 * - 属于偏主观的页面排版规则（`defaultEnabled: false`），需在配置中显式开启。
 */
export const headingBlankLines = defineRule<HeadingBlankLinesOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        // 晚于 `style/trailing-categories`、`style/trailing-whitespace` 与 `style/template-layout` 执行。
        order: 10,
        defaultEnabled: false,
    },
    parseOptions: (options): unknown => parseOptions(options),
    run({ root, options, parsedOptions, trailingMetadataNodes }): boolean {
        const opts = (parsedOptions as ResolvedOptions | undefined) ?? parseOptions(options);
        let changed = false;

        for (const child of root.childNodes) {
            if (child.type !== 'text' && child.is('heading')) {
                const beforeChanged = adjustBefore(child, opts);
                const afterChanged = adjustAfter(child, opts, trailingMetadataNodes);
                if (beforeChanged || afterChanged) {
                    changed = true;
                }
            }
        }

        return changed;
    },
});
