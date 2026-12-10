import Parser from 'wikiparser-node';
import type { Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import {
    INCLUDE_CONTROL_TYPES,
    isProtectedContentNode,
    nodeContainsNewline,
    walkTokens,
} from '../../utils/ast.js';

const RULE_ID = 'lint/invalid-self-closing-tag';

/** 提取原始 HTML 开始标签名（保留大小写）。 */
const RAW_OPEN_TAG_NAME = /^<([^\s/>]+)/u;

/** 匹配属性区末尾连续的 ASCII 水平空白。 */
const TRAILING_HORIZONTAL_SPACE = /[ \t]+$/u;

/** 历史 wikitext 中常被误作换行/分段占位符、展开语义存在歧义的 HTML 标签名（小写）。 */
const AMBIGUOUS_TAGS: ReadonlySet<string> = new Set(['p']);

interface ConfigBearer {
    getAttribute?(key: 'config'): Config | undefined;
}

interface HtmlTagSets {
    readonly normalTags: ReadonlySet<string>;
    readonly flexibleTags: ReadonlySet<string>;
    readonly voidTags: ReadonlySet<string>;
}

/** 优先读取当前节点绑定的解析配置，缺失时回退至全局 `Parser.getConfig()`。 */
const readNodeConfig = (token: Token): Config =>
    (token as ConfigBearer).getAttribute?.('config') ?? Parser.getConfig();

/** 根据 `Config.html` 构造普通标签、灵活标签与 void 标签集合（均归一化为小写）。 */
const buildHtmlTagSets = (config: Config): HtmlTagSets => {
    const [normal, flexible, voids] = config.html;
    return {
        normalTags: new Set(normal.map((tag) => tag.toLowerCase())),
        flexibleTags: new Set(flexible.map((tag) => tag.toLowerCase())),
        voidTags: new Set(voids.map((tag) => tag.toLowerCase())),
    };
};

/**
 * 判断 `AttributesToken` 是否不包含任何属性、注释或模板等非空白内容。
 *
 * 在 `wikiparser-node` 中，标签名后的空白与注释均包裹在 `html-attr-dirty` 子节点内；
 * 仅当所有子节点均为 `html-attr-dirty` 且其内部只含纯空白文本节点时，才视为无属性。
 */
const isWhitespaceOnlyAttrs = (attrs: Token): boolean =>
    attrs.childNodes.every(
        (child) =>
            child.type === 'html-attr-dirty' &&
            child.childNodes.every((node) => node.type === 'text' && /^\s*$/u.test(node.data)),
    );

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

/**
 * 将单个非法自闭合 HTML 标签原地展开为成对空标签，保留原属性与原开始标签大小写。
 */
const expandSelfClosingTag = (token: Token): boolean => {
    if (!token.is('html')) {
        return false;
    }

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
 *   （`br`/`hr`/`wbr`/`meta`/`link`），不硬编码站点特例；
 * - `order: -15` 晚于 `lint/misplaced-self-closing-tag`（`-20`）并早于 `hygiene/redundant-heading-bold`（`-10`），
 *   确保组合使用时先修正同行闭合笔误，再展开其余空自闭合标签。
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
            // 快照子节点列表，避免向后插入闭合标签时影响遍历下标。
            const children = [...container.childNodes];
            const openCounts = new Map<string, number>();
            let containerChanged = false;

            for (const child of children) {
                const isHtml = child.type !== 'text' && child.is('html');
                if (!isHtml) {
                    if (openCounts.size > 0 && nodeContainsNewline(child)) {
                        openCounts.clear();
                    }
                    continue;
                }

                const hasNewline = nodeContainsNewline(child);
                const tagName = child.name.toLowerCase();

                if (!child.closing && !child.selfClosing) {
                    if (hasNewline) {
                        openCounts.clear();
                    }
                    openCounts.set(tagName, (openCounts.get(tagName) ?? 0) + 1);
                    continue;
                }

                if (child.closing && !child.selfClosing) {
                    const count = openCounts.get(tagName) ?? 0;
                    if (count > 0) {
                        openCounts.set(tagName, count - 1);
                    }
                    if (hasNewline) {
                        openCounts.clear();
                    }
                    continue;
                }

                if (child.closing) {
                    if (hasNewline) {
                        openCounts.clear();
                    }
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
                        hasOpenSameLine && isWhitespaceOnlyAttrs(child.firstChild);

                    if (!suspectedClosingTypo && expandSelfClosingTag(child)) {
                        containerChanged = true;
                    }
                }

                if (hasNewline) {
                    openCounts.clear();
                }
            }

            return containerChanged;
        };

        walkTokens(root, (token) => {
            if (
                token !== root &&
                (isProtectedContentNode(token) || INCLUDE_CONTROL_TYPES.has(token.type))
            ) {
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
