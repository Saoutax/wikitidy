import type { Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import {
    type AstChild,
    collectIncludeControlContent,
    isProtectedContentNode,
    isWhitespaceOnlyHtmlAttrs,
    nodeContainsNewline,
    readNodeConfig,
    walkTokens,
} from '../../utils/ast.js';

const RULE_ID = 'lint/invalid-self-closing-tag';

/** 提取原始 HTML 开始标签名（保留大小写）。 */
const RAW_OPEN_TAG_NAME = /^<([^\s/>]+)/u;

/** 匹配属性区末尾连续的 ASCII 水平空白。 */
const TRAILING_HORIZONTAL_SPACE = /[ \t]+$/u;

/** 历史 wikitext 中常被误作换行/分段占位符、展开语义存在歧义的 HTML 标签名（小写）。 */
const AMBIGUOUS_TAGS: ReadonlySet<string> = new Set(['p']);

interface HtmlTagSets {
    readonly normalTags: ReadonlySet<string>;
    readonly flexibleTags: ReadonlySet<string>;
    readonly voidTags: ReadonlySet<string>;
}

/** 根据 `Config.html` 构造普通标签、灵活标签与 void 标签集合（均归一化为小写）。 */
const buildHtmlTagSets = (config: Config): HtmlTagSets => {
    const [normal, flexible, voids] = config.html;
    return {
        normalTags: new Set(normal.map(tag => tag.toLowerCase())),
        flexibleTags: new Set(flexible.map(tag => tag.toLowerCase())),
        voidTags: new Set(voids.map(tag => tag.toLowerCase())),
    };
};

/**
 * 剥离属性区末尾用于分隔 `/>` 的纯水平空白（`[ \t]+`），
 * 保留标签内原有换行符、注释、模板参数与属性间空白。
 */
const trimTrailingHorizontalWhitespace = (attrs: Token): void => {
    while (attrs.childNodes.length > 0) {
        const last = attrs.lastChild;
        if (last?.type !== 'html-attr-dirty') {
            break;
        }
        const lastInner = last.lastChild;
        if (lastInner?.type !== 'text') {
            break;
        }
        const trimmed = lastInner.data.replace(TRAILING_HORIZONTAL_SPACE, '');
        if (trimmed === lastInner.data) {
            break;
        }
        if (trimmed.length > 0) {
            lastInner.replaceData(trimmed);
            break;
        }
        lastInner.remove();
        if (last.childNodes.length === 0) {
            last.remove();
        }
    }
};

type HtmlToken = Extract<ReturnType<Token['createElement']>, { readonly type: 'html' }>;

/**
 * 将单个非法自闭合 HTML 标签原地展开为成对空标签，保留原属性与原开始标签大小写。
 */
const expandSelfClosingTag = (token: HtmlToken): boolean => {
    const rawTagMatch = RAW_OPEN_TAG_NAME.exec(token.toString());
    const rawTagName = rawTagMatch?.[1] ?? token.name;

    const closingToken = token.createElement(token.name, { closing: true });
    if (!closingToken.is('html')) {
        return false;
    }
    if (rawTagName !== token.name) {
        closingToken.replaceTag(rawTagName);
    }

    trimTrailingHorizontalWhitespace(token.firstChild);
    token.selfClosing = false;
    token.after(closingToken);
    return true;
};

/**
 * 将 wikitext 中非法自闭合的非 HTML5 void 元素展开为成对空标签
 * （例如 `<div style="clear:both" />` -> `<div style="clear:both"></div>`、
 * `<span id="anchor" />` -> `<span id="anchor"></span>`）。
 *
 * - 展开时保留原属性与原开始标签大小写（例如 `<SPAN class="x" />` -> `<SPAN class="x"></SPAN>`），
 *   并剥离 `/>` 前的尾随水平空白，保留标签内原有换行、注释与模板参数；
 * - 严格站点无关：基于当前节点的解析配置动态判定普通标签、灵活标签（`li`/`dt`/`dd`）与 void 标签
 *   （`br`/`hr`/`wbr`/`meta`/`link`），不硬编码站点特例。
 *
 * **安全边界（`unsafe`）**：
 * - 在 HTML5 / RemexHtml 语义下，非法自闭合标签（如 `<div />`）会被解析为未闭合的开始标签；
 *   展开为 `<div></div>` 会改变后续内容的 DOM 嵌套语义，因此本规则标记为 `unsafe` 且默认关闭，须显式开启；
 * - 跳过 HTML5 void 元素、可省略闭合标签的灵活元素（`li`/`dt`/`dd`）、存在换行占位歧义的 `<p />`、
 *   闭合兼自闭合标签（`</div/>`，由 `lint/self-closing-end-tag` 处理）；
 * - 疑似闭合笔误保护：同一容器同一行前面若存在未闭合的同名开始标签，对无属性（含仅空白）的自闭合标签一律跳过不展开；
 * - 跳过受保护扩展标签（`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`）、HTML 注释
 *   与嵌入控制标签（`<includeonly>`、`<noinclude>`、`<onlyinclude>`）内部；允许处理 `<ref>` 等普通扩展标签内部。
 */
export const invalidSelfClosingTag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'ast-fix',
        // 晚于 lint/misplaced-self-closing-tag (-20)，早于 hygiene/redundant-heading-bold (-10)。
        order: -15,
        defaultEnabled: false,
    },
    run({ root }): boolean {
        const includeContent = collectIncludeControlContent(root);
        let cachedConfig: Config | undefined;
        let cachedSets: HtmlTagSets | undefined;
        let changed = false;

        const getTagSets = (token: Token): HtmlTagSets => {
            const config = readNodeConfig(token);
            if (cachedConfig !== config || cachedSets === undefined) {
                cachedConfig = config;
                cachedSets = buildHtmlTagSets(config);
            }
            return cachedSets;
        };

        const fixContainer = (container: Token): boolean => {
            // `wikiparser-node` 在变更子节点时会替换 `childNodes` 引用，此处持有的数组可安全迭代。
            const { childNodes } = container;
            const openCounts = new Map<string, number>();
            const clearOpenCountsOnNewline = (child: AstChild): void => {
                if (openCounts.size > 0 && nodeContainsNewline(child)) {
                    openCounts.clear();
                }
            };
            let containerChanged = false;

            for (const child of childNodes) {
                if (child.type !== 'text' && includeContent.has(child)) {
                    openCounts.clear();
                    continue;
                }
                if (child.type === 'text' || !child.is('html')) {
                    clearOpenCountsOnNewline(child);
                    continue;
                }

                const tagName = child.name.toLowerCase();

                if (!child.closing && !child.selfClosing) {
                    clearOpenCountsOnNewline(child);
                    openCounts.set(tagName, (openCounts.get(tagName) ?? 0) + 1);
                    continue;
                }

                if (child.closing && !child.selfClosing) {
                    const count = openCounts.get(tagName) ?? 0;
                    if (count <= 1) {
                        openCounts.delete(tagName);
                    } else {
                        openCounts.set(tagName, count - 1);
                    }
                    clearOpenCountsOnNewline(child);
                    continue;
                }

                if (child.closing) {
                    clearOpenCountsOnNewline(child);
                    continue;
                }

                // 到此满足 !child.closing && child.selfClosing。
                const { normalTags, flexibleTags, voidTags } = getTagSets(child);
                const isExpandableTag =
                    normalTags.has(tagName) &&
                    !flexibleTags.has(tagName) &&
                    !voidTags.has(tagName) &&
                    !AMBIGUOUS_TAGS.has(tagName);

                if (isExpandableTag) {
                    const hasOpenSameLine = (openCounts.get(tagName) ?? 0) > 0;
                    const suspectedClosingTypo =
                        hasOpenSameLine && isWhitespaceOnlyHtmlAttrs(child.firstChild);

                    if (!suspectedClosingTypo && expandSelfClosingTag(child)) {
                        containerChanged = true;
                    }
                }

                clearOpenCountsOnNewline(child);
            }

            return containerChanged;
        };

        walkTokens(root, token => {
            if (isProtectedContentNode(token) || includeContent.has(token)) {
                return false;
            }
            if (token.childNodes.length > 0 && fixContainer(token)) {
                changed = true;
            }
            return true;
        });

        return changed;
    },
});
