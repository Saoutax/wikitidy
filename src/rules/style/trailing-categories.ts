import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import {
    type AstChild,
    countTrailingNewlines,
    nodeEndsWithNewline,
    replaceChildrenInPlace,
} from '../../utils/ast.js';
import { getParsedOptions, readBlankLineCountOption, readEnumOption } from '../../utils/options.js';
import {
    compactParts,
    findProtectedPrefixEnd,
    hasHazardousMetadataRemoval,
    hasIncludeControlTag,
    isPreformattedLine,
    type LineItem,
    pruneLogicalLines,
    serializeLogicalLines,
    splitTopLevelLines,
    trimTrailingBlankLines,
} from '../../utils/top-level-lines.js';
import type { BlankLineCount } from './heading-blank-lines.js';

const RULE_ID = 'style/trailing-categories';
const CATEGORY_STYLE_VALUES = ['multiline', 'inline'] as const;

/** 分类在页面末尾的排版方式：`'multiline'` 为每行一条，`'inline'` 为单行紧贴。 */
export type CategoryStyle = (typeof CATEGORY_STYLE_VALUES)[number];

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

const parseOptions = (options: RuleOptions): ResolvedOptions => ({
    categoryStyle: readEnumOption(
        options.categoryStyle,
        'categoryStyle',
        RULE_ID,
        CATEGORY_STYLE_VALUES,
        'multiline',
    ),
    langlinkPrefixes: readLanglinkPrefixes(options.langlinkPrefixes),
    blankLines: readBlankLineCountOption(options.blankLines, 'blankLines', RULE_ID, 1),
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
        !target.childNodes.every(child => child.type === 'text')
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

/** 文末的未闭合表格或注释会吞入追加的链接；注释也可能嵌在标题尾部。 */
const hasOpenTail = (root: Token): boolean => {
    for (
        let node: AstChild | undefined = root.lastChild;
        node && node.type !== 'text';
        node = node.lastChild
    ) {
        if ((node.is('comment') || node.is('table')) && !node.closed) {
            return true;
        }
    }
    return false;
};

/**
 * 将顶层分类移动至页面最末尾，并将显式配置的跨语言链接置于分类之后的最末尾。
 *
 * **安全边界（`safe`）**：
 * - 仅作用于直接位于根节点下的 `category` 节点与匹配 `langlinkPrefixes` 的顶层 `link` 节点，
 *   保持各自原有相对顺序；`{{DEFAULTSORT:...}}` 保持原位不动；
 * - 保留受保护位置之前的同类链接，文末为未闭合注释或表格时跳过重排；
 * - 遇到包含 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 的页面时整页跳过，
 *   避免破坏模板嵌入时的空白与渲染语义；
 * - 跳过以行首空格开头的预格式化（`<pre>`）行上的节点，并在移走行首节点后剥离新露出的行首空格，
 *   防止意外触发 `<pre>`；
 * - 若移走逻辑行首（含仅前置 HTML 注释）节点后会露出 MediaWiki 行首块级语法或任意非文本节点
 *   （如模板、解析器函数、链接等），保守保留该行首前缀不动；保留可能形成标题或引发行内语法粘连的元数据；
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
    parseOptions: (options): unknown => parseOptions(options),
    run({ root, options, parsedOptions, trailingMetadataNodes }): boolean {
        const opts = getParsedOptions(parsedOptions, options, parseOptions);
        if (
            root.type !== 'root' ||
            !root.childNodes.some(
                node =>
                    node.type === 'category' ||
                    (opts.langlinkPrefixes.size > 0 && node.type === 'link'),
            ) ||
            hasOpenTail(root) ||
            hasIncludeControlTag(root)
        ) {
            return false;
        }

        const lines = splitTopLevelLines<MetadataKind>(root, token => {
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
        for (const line of lines) {
            const protectedEnd =
                isPreformattedLine(line) || hasHazardousMetadataRemoval(line, isMovableItem)
                    ? line.items.length
                    : findProtectedPrefixEnd(line.items, isMovableItem);
            for (const [index, item] of line.items.entries()) {
                if (!isMovableItem(item)) {
                    continue;
                }
                const group = item.kind === 'category' ? categories : langlinks;
                if (index < protectedEnd) {
                    // 更早的同类链接不能跨过这个固定位置，否则会反转排序键的优先级。
                    group.length = 0;
                } else {
                    group.push(item.token);
                }
            }
        }

        if (categories.length === 0 && langlinks.length === 0) {
            return false;
        }
        const movable = new Set([...categories, ...langlinks]);
        const { keptLines } = pruneLogicalLines(
            lines,
            item => isMovableItem(item) && movable.has(item.token),
        );

        // 无论本次是否实际发生重排，均登记文末元数据节点，避免后续空行规则与之拉扯。
        if (trailingMetadataNodes !== undefined) {
            for (const token of movable) {
                trailingMetadataNodes.add(token);
            }
        }

        const originalCode = root.toString();
        const hasTrailingNewline = originalCode.endsWith('\n');

        trimTrailingBlankLines(keptLines);
        const bodyParts = compactParts(serializeLogicalLines(keptLines));
        const blockSeparator = '\n'.repeat(opts.blankLines + 1);

        if (bodyParts.length > 0) {
            const lastBody = bodyParts.at(-1);
            if (lastBody !== undefined) {
                const existingNewlines =
                    typeof lastBody === 'string'
                        ? countTrailingNewlines(lastBody)
                        : nodeEndsWithNewline(lastBody)
                          ? countTrailingNewlines(lastBody.toString())
                          : 0;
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
            .map(part => (typeof part === 'string' ? part : part.toString()))
            .join('');
        if (nextCode === originalCode) {
            return false;
        }

        replaceChildrenInPlace(root, finalParts);
        return true;
    },
});
