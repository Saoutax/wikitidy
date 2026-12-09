import type { RuleOptions, Token } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { walkTokens } from '../../utils/ast.js';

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

const readBlankLineCount = (
    value: unknown,
    field: 'before' | 'after',
    fallback: BlankLineCount,
): BlankLineCount => {
    if (value === undefined) {
        return fallback;
    }
    if (value === 0 || value === 1) {
        return value;
    }
    throw new TypeError(`Invalid "${field}" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readOptions = (options: RuleOptions): ResolvedOptions => {
    const before = readBlankLineCount(options.before, 'before', 1);
    const after = readBlankLineCount(options.after, 'after', 0);
    const { allowConsecutive } = options;
    if (allowConsecutive !== undefined && typeof allowConsecutive !== 'boolean') {
        throw new TypeError(
            `Invalid "allowConsecutive" option for ${RULE_ID}: ${JSON.stringify(allowConsecutive)}`,
        );
    }
    return {
        before,
        after,
        allowConsecutive: allowConsecutive ?? true,
    };
};

const isWhitespaceOnly = (text: string): boolean => /^[ \t\n]*$/u.test(text);
const isNewlinesOnly = (text: string): boolean => /^\n+$/u.test(text);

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
    if (last?.type !== 'text') {
        return 0;
    }
    const match = /\n+$/u.exec(last.data);
    return match === null ? 0 : match[0].length;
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
    if (prev === undefined || prev.type !== 'text') {
        return false;
    }
    // 文档开头（BOF）前仅存在空白时，保持原样以免误删有意留白。
    if (prev.previousSibling === undefined && isWhitespaceOnly(prev.data)) {
        return false;
    }

    const prevSibling = prev.previousSibling;
    const isBetweenHeadings = prevSibling?.is('heading') === true && isNewlinesOnly(prev.data);
    if (isBetweenHeadings) {
        if (opts.allowConsecutive) {
            return false;
        }
        // 相邻标题之间同时受前一个标题的 after 与本标题的 before 约束，取二者较大值加 1 作为折中：
        // 单独一方为 0 时仍会插入另一方的空行（如 before=0、after=1 时标题间仍有 1 个空行）。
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

    const match = /\n+$/u.exec(prev.data);
    if (match === null) {
        return false;
    }

    const targetNewlines = opts.before + 1;
    if (match[0].length === targetNewlines) {
        return false;
    }

    const next = prev.data.slice(0, match.index) + '\n'.repeat(targetNewlines);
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
    startNode: Token['childNodes'][number],
    trailingMetadataNodes?: ReadonlySet<Token>,
): boolean => {
    for (
        let cur: Token['childNodes'][number] | undefined = startNode;
        cur !== undefined;
        cur = cur.nextSibling
    ) {
        if (cur.type === 'text') {
            if (!isWhitespaceOnly(cur.data)) {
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
    if (nextNode === undefined || nextNode.type !== 'text') {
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
 *   （`allowConsecutive: false` 时，连续标题间的空行数取 `max(before, after) + 1` 的折中语义）；
 * - 属于偏主观的页面排版规则（`defaultEnabled: false`），需在配置中显式开启。
 */
export const headingBlankLines = defineRule<HeadingBlankLinesOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        // 晚于 `style/trailing-categories` 与 `style/trailing-whitespace` 执行，基于最终文档结构与空行整理。
        order: 10,
        defaultEnabled: false,
    },
    run({ root, options, trailingMetadataNodes }): boolean {
        const opts = readOptions(options);
        let changed = false;

        walkTokens(root, (token) => {
            if (token.is('heading')) {
                if (token.parentNode === root) {
                    const beforeChanged = adjustBefore(token, opts);
                    const afterChanged = adjustAfter(token, opts, trailingMetadataNodes);
                    if (beforeChanged || afterChanged) {
                        changed = true;
                    }
                }
                return false;
            }
            return true;
        });

        return changed;
    },
});
