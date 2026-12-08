import type { RuleOptions, Token } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { walkTokens } from '../../utils/ast.js';
import type { BlankLineCount } from './heading-blank-lines.js';

const RULE_ID = 'style/trailing-categories';

/** 分类在页面末尾的排版方式：`'multiline'` 为每行一条，`'inline'` 为单行紧贴。 */
export type CategoryStyle = 'multiline' | 'inline';

/** `style/trailing-categories` 规则的配置选项。 */
export interface TrailingCategoriesOptions {
    /** 分类在末尾的排版方式：`'multiline'` 每行一条（默认），`'inline'` 单行紧贴；跨语言链接始终每行一条。 */
    readonly categoryStyle?: CategoryStyle;
    /** 需要一并移至最末的跨语言链接前缀列表（大小写不敏感，如 `['en', 'ja']`），默认为空数组。 */
    readonly langlinkPrefixes?: readonly string[];
    /** 正文与分类之间、分类与跨语言链接之间保留的空行数（`0` 或 `1`），默认为 `1`。 */
    readonly blankLines?: BlankLineCount;
}

interface ResolvedOptions {
    readonly categoryStyle: CategoryStyle;
    readonly langlinkPrefixes: ReadonlySet<string>;
    readonly blankLines: BlankLineCount;
}

type LineItem =
    | { readonly kind: 'text'; value: string }
    | { readonly kind: 'other'; readonly token: Token }
    | { readonly kind: 'category'; readonly token: Token }
    | { readonly kind: 'langlink'; readonly token: Token };

interface LogicalLine {
    items: LineItem[];
    endedByNewline: boolean;
}

/** 嵌入控制标签节点类型；出现任一此类节点即视为模板/可嵌入页面，整页跳过。 */
const INCLUDE_CONTROL_TYPES: ReadonlySet<string> = new Set(['include', 'noinclude', 'onlyinclude']);

/** 会触发 MediaWiki 行首块级语法的前缀（列表、定义列表、标题、水平线、表格）。 */
const LINE_START_BLOCK_SYNTAX = /^(?:[*#;:=]|----|\{\|)/u;

const isHorizontalWhitespaceOnly = (text: string): boolean => /^[ \t]*$/u.test(text);

const readCategoryStyle = (value: unknown): CategoryStyle => {
    if (value === undefined) {
        return 'multiline';
    }
    if (value === 'multiline' || value === 'inline') {
        return value;
    }
    throw new TypeError(`Invalid "categoryStyle" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readLanglinkPrefixes = (value: unknown): ReadonlySet<string> => {
    if (value === undefined) {
        return new Set();
    }
    if (!Array.isArray(value)) {
        throw new TypeError(
            `Invalid "langlinkPrefixes" option for ${RULE_ID}: ${JSON.stringify(value)}`,
        );
    }
    const prefixes = new Set<string>();
    for (const item of value) {
        if (typeof item !== 'string') {
            throw new TypeError(
                `Invalid "langlinkPrefixes" entry for ${RULE_ID}: ${JSON.stringify(item)}`,
            );
        }
        const normalized = item.trim().toLowerCase();
        if (normalized.length === 0 || normalized.includes(':')) {
            throw new TypeError(
                `Invalid "langlinkPrefixes" entry for ${RULE_ID}: ${JSON.stringify(item)}`,
            );
        }
        prefixes.add(normalized);
    }
    return prefixes;
};

const readBlankLines = (value: unknown): BlankLineCount => {
    if (value === undefined) {
        return 1;
    }
    if (value === 0 || value === 1) {
        return value;
    }
    throw new TypeError(`Invalid "blankLines" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readOptions = (options: RuleOptions): ResolvedOptions => ({
    categoryStyle: readCategoryStyle(options.categoryStyle),
    langlinkPrefixes: readLanglinkPrefixes(options.langlinkPrefixes),
    blankLines: readBlankLines(options.blankLines),
});

/** 检查文档中是否存在 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 嵌入控制标签。 */
const hasIncludeControlTag = (root: Token): boolean => {
    let found = false;
    walkTokens(root, (token) => {
        if (INCLUDE_CONTROL_TYPES.has(token.type)) {
            found = true;
            return false;
        }
        return !found;
    });
    return found;
};

/**
 * 判断顶层 `link` 节点是否为匹配 `prefixes` 的跨语言链接。
 *
 * 严格排除带管道符显示文本的链接（`childNodes.length !== 1`）、目标含非文本节点的链接、
 * 以及带前导冒号的正文可见跨语言内链（如 `[[:en:Foo]]`）。
 */
const isLangLink = (token: Token, prefixes: ReadonlySet<string>): boolean => {
    if (prefixes.size === 0 || !token.is('link') || token.childNodes.length !== 1) {
        return false;
    }
    const { firstChild: target } = token;
    if (
        target.childNodes.length === 0 ||
        !target.childNodes.every((child) => child.type === 'text')
    ) {
        return false;
    }

    const raw = target.text().trimStart();
    if (raw.startsWith(':')) {
        return false;
    }
    const colonIndex = raw.indexOf(':');
    if (colonIndex <= 0) {
        return false;
    }
    const prefix = raw.slice(0, colonIndex).trim().toLowerCase();
    const pageTitle = raw.slice(colonIndex + 1).trim();
    return pageTitle.length > 0 && prefixes.has(prefix);
};

/** 将 `root.childNodes` 按顶层 `\n` 切分为逻辑行。 */
const splitTopLevelLines = (root: Token, prefixes: ReadonlySet<string>): LogicalLine[] => {
    const lines: LogicalLine[] = [{ items: [], endedByNewline: false }];
    let current = lines[0]!;

    for (const child of root.childNodes) {
        if (child.type === 'text') {
            const segments = child.data.split('\n');
            for (let i = 0; i < segments.length; i++) {
                const segment = segments[i]!;
                if (segment.length > 0) {
                    current.items.push({ kind: 'text', value: segment });
                }
                if (i < segments.length - 1) {
                    current.endedByNewline = true;
                    current = { items: [], endedByNewline: false };
                    lines.push(current);
                }
            }
            continue;
        }

        if (child.is('category')) {
            current.items.push({ kind: 'category', token: child });
        } else if (isLangLink(child, prefixes)) {
            current.items.push({ kind: 'langlink', token: child });
        } else {
            current.items.push({ kind: 'other', token: child });
            // 如 `heading` 的 `heading-trail` 自带末尾换行时，其后的节点位于新行行首。
            if (child.toString().endsWith('\n')) {
                current = { items: [], endedByNewline: false };
                lines.push(current);
            }
        }
    }

    return lines;
};

const isMovableItem = (
    item: LineItem,
): item is { readonly kind: 'category' | 'langlink'; readonly token: Token } =>
    item.kind === 'category' || item.kind === 'langlink';

const isBlankLine = (line: LogicalLine): boolean =>
    line.endedByNewline &&
    line.items.every((item) => item.kind === 'text' && isHorizontalWhitespaceOnly(item.value));

const isPreformattedLine = (line: LogicalLine): boolean => {
    const [first] = line.items;
    return first !== undefined && first.kind === 'text' && first.value.startsWith(' ');
};

const isAtLogicalLineStart = (kept: readonly LineItem[]): boolean =>
    kept.every((item) => item.kind === 'other' && item.token.type === 'comment');

/**
 * 计算逻辑行首受保护前缀的结束下标（半开区间 `[0, protectedEnd)`）。
 *
 * 跳过行首纯水平空白与 HTML 注释后，若存在待移动节点，且移走它们并剥离紧随的
 * 水平空白后新露出的行首文本会触发 MediaWiki 行首块级语法（`*`、`#`、`;`、`:`、
 * `=`、`----`、`{|`），则保留该前缀中的所有待移动节点不动，避免改变渲染语义。
 */
const findProtectedPrefixEnd = (items: readonly LineItem[]): number => {
    let seenMovable = false;
    let i = 0;

    for (; i < items.length; i++) {
        const item = items[i]!;
        if (isMovableItem(item)) {
            seenMovable = true;
            continue;
        }
        if (item.kind === 'text' && isHorizontalWhitespaceOnly(item.value)) {
            continue;
        }
        if (item.kind === 'other' && item.token.type === 'comment') {
            continue;
        }
        break;
    }

    if (!seenMovable || i >= items.length) {
        return 0;
    }

    const exposed = items[i]!;
    if (exposed.kind === 'text') {
        const leadingTrimmed = exposed.value.replace(/^[ \t]+/u, '');
        if (LINE_START_BLOCK_SYNTAX.test(leadingTrimmed)) {
            return i;
        }
    }
    return 0;
};

/**
 * 从混合行中移除下标 `>= protectedPrefixEnd` 的待移动节点，同时清理相邻空白：
 * - 节点两侧均有水平空白时合并为单个空格；
 * - 位于逻辑行首（含仅前置 HTML 注释）的节点移除后，剥离新露出的行首水平空白（避免意外触发 `<pre>`）；
 * - 位于行尾的节点移除后，剥离新露出的行尾水平空白。
 */
const stripMovablesFromMixedLine = (
    items: readonly LineItem[],
    protectedPrefixEnd: number,
): LineItem[] => {
    const kept: LineItem[] = [];
    let removedSinceLastKept = false;
    let removedAtLineStart = false;

    for (let i = 0; i < items.length; i++) {
        const item = items[i]!;
        if (i >= protectedPrefixEnd && isMovableItem(item)) {
            if (isAtLogicalLineStart(kept)) {
                removedAtLineStart = true;
            }
            removedSinceLastKept = true;
            continue;
        }

        if (item.kind === 'text') {
            let { value } = item;
            if (isAtLogicalLineStart(kept) && removedAtLineStart) {
                value = value.replace(/^[ \t]+/u, '');
                removedAtLineStart = false;
            } else if (removedSinceLastKept) {
                const prev = kept[kept.length - 1];
                if (
                    prev !== undefined &&
                    prev.kind === 'text' &&
                    /[ \t]+$/u.test(prev.value) &&
                    /^[ \t]+/u.test(value)
                ) {
                    prev.value = prev.value.replace(/[ \t]+$/u, ' ');
                    value = value.replace(/^[ \t]+/u, '');
                }
            }
            removedSinceLastKept = false;
            if (value.length > 0) {
                const prev = kept[kept.length - 1];
                if (prev !== undefined && prev.kind === 'text') {
                    prev.value += value;
                } else {
                    kept.push({ kind: 'text', value });
                }
            }
            continue;
        }

        removedSinceLastKept = false;
        if (!(item.kind === 'other' && item.token.type === 'comment')) {
            removedAtLineStart = false;
        }
        kept.push(item);
    }

    if (removedSinceLastKept) {
        const last = kept[kept.length - 1];
        if (last !== undefined && last.kind === 'text') {
            last.value = last.value.replace(/[ \t]+$/u, '');
            if (last.value.length === 0) {
                kept.pop();
            }
        }
    }

    return kept;
};

const countTrailingNewlines = (text: string): number => {
    const match = /\n+$/u.exec(text);
    return match === null ? 0 : match[0].length;
};

/** 合并相邻字符串片段，跳过空字符串，得到可直接用于 `root.append()` 的序列。 */
const compactParts = (parts: ReadonlyArray<Token | string>): Array<Token | string> => {
    const result: Array<Token | string> = [];
    for (const part of parts) {
        if (typeof part === 'string') {
            if (part.length === 0) {
                continue;
            }
            const prev = result[result.length - 1];
            if (typeof prev === 'string') {
                result[result.length - 1] = prev + part;
            } else {
                result.push(part);
            }
        } else {
            result.push(part);
        }
    }
    return result;
};

/**
 * 将顶层分类移动至页面最末尾，并将显式配置的跨语言链接置于分类之后的最末尾。
 *
 * - 仅作用于直接位于根节点下的 `category` 节点与匹配 `langlinkPrefixes` 的顶层 `link` 节点，
 *   保持各自原有相对顺序；`{{DEFAULTSORT:...}}` 保持原位不动。
 * - 遇到包含 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 的页面时整页跳过，
 *   避免破坏模板嵌入时的空白与渲染语义。
 * - 跳过以行首空格开头的预格式化（`<pre>`）行上的节点，并在移走行首节点后剥离新露出的行首空格，
 *   防止意外触发 `<pre>`。
 * - 属于偏主观的页面排版规则（`defaultEnabled: false`），需在配置中显式开启。
 */
export const trailingCategories = defineRule<TrailingCategoriesOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        // 先于同阶段的空行整理规则执行，使 `style/heading-blank-lines` 基于重排后的文档结构运行。
        order: -10,
        defaultEnabled: false,
    },
    run({ root, options, trailingMetadataNodes }): boolean {
        const opts = readOptions(options);
        if (hasIncludeControlTag(root)) {
            return false;
        }

        const originalCode = root.toString();
        const hasTrailingNewline = originalCode.endsWith('\n');
        const lines = splitTopLevelLines(root, opts.langlinkPrefixes);

        const categories: Token[] = [];
        const langlinks: Token[] = [];
        const keptLines: LogicalLine[] = [];
        let pendingCollapseAfterRemovedLine = false;
        let removedLeadingOnlyLines = true;

        for (const line of lines) {
            const protectedPrefixEnd = findProtectedPrefixEnd(line.items);
            const hasMovable = line.items.some(
                (item, index) => index >= protectedPrefixEnd && isMovableItem(item),
            );
            if (!hasMovable || isPreformattedLine(line)) {
                if (pendingCollapseAfterRemovedLine && isBlankLine(line)) {
                    const prevKept = keptLines[keptLines.length - 1];
                    if (prevKept === undefined || isBlankLine(prevKept)) {
                        pendingCollapseAfterRemovedLine = false;
                        continue;
                    }
                }
                pendingCollapseAfterRemovedLine = false;
                if (!isBlankLine(line) && line.items.length > 0) {
                    removedLeadingOnlyLines = false;
                }
                keptLines.push(line);
                continue;
            }

            const isPureMetadataLine =
                protectedPrefixEnd === 0 &&
                line.items.every(
                    (item) =>
                        isMovableItem(item) ||
                        (item.kind === 'text' && isHorizontalWhitespaceOnly(item.value)),
                );

            for (let i = protectedPrefixEnd; i < line.items.length; i++) {
                const item = line.items[i]!;
                if (item.kind === 'category') {
                    categories.push(item.token);
                } else if (item.kind === 'langlink') {
                    langlinks.push(item.token);
                }
            }

            if (isPureMetadataLine) {
                // 纯元数据行被移除后，若前后均为孤立空行（或处于文档最开头），收口紧随其后的多余空行。
                if (removedLeadingOnlyLines || keptLines.length > 0) {
                    pendingCollapseAfterRemovedLine = true;
                }
                continue;
            }

            removedLeadingOnlyLines = false;
            pendingCollapseAfterRemovedLine = false;
            keptLines.push({
                items: stripMovablesFromMixedLine(line.items, protectedPrefixEnd),
                endedByNewline: line.endedByNewline,
            });
        }

        if (categories.length === 0 && langlinks.length === 0) {
            return false;
        }

        // 无论本次是否实际发生重排，均登记文末元数据节点，避免后续空行规则与之拉扯。
        if (trailingMetadataNodes !== undefined) {
            for (const token of categories) {
                trailingMetadataNodes.add(token);
            }
            for (const token of langlinks) {
                trailingMetadataNodes.add(token);
            }
        }

        // 裁掉正文末尾的纯空白行与空行。
        while (keptLines.length > 0) {
            const last = keptLines[keptLines.length - 1]!;
            const isEmpty = last.items.every(
                (item) => item.kind === 'text' && isHorizontalWhitespaceOnly(item.value),
            );
            if (isEmpty) {
                keptLines.pop();
            } else {
                break;
            }
        }

        const rawParts: Array<Token | string> = [];
        for (let i = 0; i < keptLines.length; i++) {
            const line = keptLines[i]!;
            for (const item of line.items) {
                if (item.kind === 'text') {
                    rawParts.push(item.value);
                } else {
                    rawParts.push(item.token);
                }
            }
            if (line.endedByNewline && i < keptLines.length - 1) {
                rawParts.push('\n');
            }
        }

        const blockSeparator = '\n'.repeat(opts.blankLines + 1);
        const bodyParts = compactParts(rawParts);
        const hasBody = bodyParts.length > 0;

        if (hasBody) {
            const lastBody = bodyParts[bodyParts.length - 1]!;
            const existingNewlines =
                typeof lastBody === 'string'
                    ? countTrailingNewlines(lastBody)
                    : countTrailingNewlines(lastBody.toString());
            const neededNewlines = Math.max(0, opts.blankLines + 1 - existingNewlines);
            if (neededNewlines > 0) {
                bodyParts.push('\n'.repeat(neededNewlines));
            }
        }

        const categorySeparator = opts.categoryStyle === 'multiline' ? '\n' : '';
        for (let i = 0; i < categories.length; i++) {
            if (i > 0 && categorySeparator.length > 0) {
                bodyParts.push(categorySeparator);
            }
            bodyParts.push(categories[i]!);
        }

        if (categories.length > 0 && langlinks.length > 0) {
            bodyParts.push(blockSeparator);
        }

        for (let i = 0; i < langlinks.length; i++) {
            if (i > 0) {
                bodyParts.push('\n');
            }
            bodyParts.push(langlinks[i]!);
        }

        if (hasTrailingNewline) {
            bodyParts.push('\n');
        }

        const finalParts = compactParts(bodyParts);
        const nextCode = finalParts
            .map((part) => (typeof part === 'string' ? part : part.toString()))
            .join('');
        if (nextCode === originalCode) {
            return false;
        }

        for (let i = root.childNodes.length - 1; i >= 0; i--) {
            root.childNodes[i]?.remove();
        }
        root.append(...finalParts);
        root.normalize();
        return true;
    },
});
