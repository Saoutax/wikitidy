import type { RuleOptions, Token } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import type { LineItem, LogicalLine } from '../../utils/top-level-lines.js';
import {
    compactParts,
    findProtectedPrefixEnd,
    hasIncludeControlTag,
    isBlankLine,
    isBlankOrEmptyLine,
    isHorizontalWhitespaceOnly,
    isPreformattedLine,
    splitTopLevelLines,
    stripItemsFromMixedLine,
} from '../../utils/top-level-lines.js';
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

type MetadataKind = 'category' | 'langlink';
type MetadataLineItem = LineItem<MetadataKind>;
type MetadataLogicalLine = LogicalLine<MetadataKind>;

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

/**
 * 判断顶层 `link` 节点是否为匹配 `prefixes` 的跨语言链接。
 *
 * 严格排除带管道符显示文本的链接（`childNodes.length !== 1`）、目标含非文本节点的链接、
 * 以及带前导冒号的正文可见跨语言内部链接（如 `[[:en:Foo]]`）。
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

const isMovableItem = (
    item: MetadataLineItem,
): item is { readonly kind: MetadataKind; readonly token: Token } =>
    item.kind === 'category' || item.kind === 'langlink';

const countTrailingNewlines = (text: string): number => {
    const match = /\n+$/u.exec(text);
    return match === null ? 0 : match[0].length;
};

/**
 * 将顶层分类移动至页面最末尾，并将显式配置的跨语言链接置于分类之后的最末尾。
 *
 * **安全边界（`safe`）**：
 * - 仅作用于直接位于根节点下的 `category` 节点与匹配 `langlinkPrefixes` 的顶层 `link` 节点，
 *   保持各自原有相对顺序；`{{DEFAULTSORT:...}}` 保持原位不动；
 * - 遇到包含 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 的页面时整页跳过，
 *   避免破坏模板嵌入时的空白与渲染语义；
 * - 跳过以行首空格开头的预格式化（`<pre>`）行上的节点，并在移走行首节点后剥离新露出的行首空格，
 *   防止意外触发 `<pre>`；
 * - 若移走逻辑行首（含仅前置 HTML 注释）节点后会露出 MediaWiki 行首块级语法或任意非文本节点
 *   （如模板、解析器函数、链接等），保守保留该行首前缀不动；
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
        const lines = splitTopLevelLines<MetadataKind>(root, (token) => {
            if (token.is('category')) {
                return 'category';
            }
            if (isLangLink(token, opts.langlinkPrefixes)) {
                return 'langlink';
            }
            return 'other';
        });

        const categories: Token[] = [];
        const langlinks: Token[] = [];
        const keptLines: MetadataLogicalLine[] = [];
        let pendingCollapseAfterRemovedLine = false;
        let removedLeadingOnlyLines = true;

        for (const line of lines) {
            const protectedPrefixEnd = findProtectedPrefixEnd(line.items, isMovableItem);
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
                const item = line.items[i];
                if (item === undefined) {
                    continue;
                }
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
                items: stripItemsFromMixedLine(
                    line.items,
                    (item, index) => index >= protectedPrefixEnd && isMovableItem(item),
                ),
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
            const last = keptLines[keptLines.length - 1];
            if (last !== undefined && isBlankOrEmptyLine(last)) {
                keptLines.pop();
            } else {
                break;
            }
        }

        const rawParts: Array<Token | string> = [];
        for (let i = 0; i < keptLines.length; i++) {
            const line = keptLines[i];
            if (line === undefined) {
                continue;
            }
            for (const item of line.items) {
                rawParts.push(item.kind === 'text' ? item.value : item.token);
            }
            if (line.endedByNewline && i < keptLines.length - 1) {
                rawParts.push('\n');
            }
        }

        const blockSeparator = '\n'.repeat(opts.blankLines + 1);
        const bodyParts = compactParts(rawParts);
        const hasBody = bodyParts.length > 0;

        if (hasBody) {
            const lastBody = bodyParts[bodyParts.length - 1];
            if (lastBody !== undefined) {
                const existingNewlines =
                    typeof lastBody === 'string'
                        ? countTrailingNewlines(lastBody)
                        : countTrailingNewlines(lastBody.toString());
                const neededNewlines = Math.max(0, opts.blankLines + 1 - existingNewlines);
                if (neededNewlines > 0) {
                    bodyParts.push('\n'.repeat(neededNewlines));
                }
            }
        }

        const categorySeparator = opts.categoryStyle === 'multiline' ? '\n' : '';
        for (let i = 0; i < categories.length; i++) {
            const token = categories[i];
            if (token === undefined) {
                continue;
            }
            if (i > 0 && categorySeparator.length > 0) {
                bodyParts.push(categorySeparator);
            }
            bodyParts.push(token);
        }

        if (categories.length > 0 && langlinks.length > 0) {
            bodyParts.push(blockSeparator);
        }

        for (let i = 0; i < langlinks.length; i++) {
            const token = langlinks[i];
            if (token === undefined) {
                continue;
            }
            if (i > 0) {
                bodyParts.push('\n');
            }
            bodyParts.push(token);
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
