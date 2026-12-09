import Parser from 'wikiparser-node';
import type { Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';

const RULE_ID = 'hygiene/redundant-template-prefix';

/** MediaWiki 标准模板命名空间 ID（核心固定常量）。 */
const TEMPLATE_NS = 10;

/**
 * 校验命名空间别名时使用的非主命名空间默认值。
 *
 * 传入非 `0` 值可跳过跨维基前缀匹配，避免同名跨维基前缀抢先截断模板命名空间别名识别。
 */
const ALIAS_CHECK_DEFAULT_NS = 1;

/** 仅含 ASCII 水平空白或换行的纯空白匹配。 */
const WHITESPACE_ONLY = /^[ \t\n]*$/u;

/**
 * 匹配模板名首个有效文本节点开头的冗余命名空间前缀：
 * - 分组 1：前缀之前的外侧空白（保留）；
 * - 可选前导冒号 `:` 及紧随空白（随前缀一并剥离）；
 * - 分组 2：待校验的命名空间候选词；
 * - 冒号及冒号后紧邻的水平空白 `[ \t]*`（随前缀一并剥离，保留换行）。
 */
const PREFIX_PATTERN = /^([ \t\n]*)(?::[ \t\n]*)?([^:\n]+?)[ \t\n]*:([ \t]*)/u;

/** 清理引用修饰符中夹杂的 HTML 注释。 */
const HTML_COMMENT_PATTERN = /<!--[\s\S]*?(?:-->|$)/gu;

/** 匹配可能触发解析器函数的首个半角或全角冒号。 */
const MAGIC_WORD_COLON = /[:：]/u;

type AstChild = Token['childNodes'][number];
type AstText = Extract<AstChild, { readonly type: 'text' }>;

/**
 * 依据当前解析配置查找魔术字或解析器函数的规范名（canonical name）。
 */
const getCanonicalMagicWord = (
    name: string,
    parserFunction: Config['parserFunction'],
): string | undefined => {
    const [insensitive, sensitive] = parserFunction;
    if (Object.hasOwn(sensitive, name)) {
        return sensitive[name];
    }
    const lower = name.toLowerCase();
    if (Object.hasOwn(insensitive, lower)) {
        return insensitive[lower];
    }
    return undefined;
};

/**
 * 判断模板原修饰符是否属于 `raw` 类别（如 `msg:`、`raw:` 及其站点本地化别名）。
 */
const isRawTransclusionModifier = (modifier: string, rawModifiers: readonly string[]): boolean => {
    if (modifier.length === 0) {
        return false;
    }
    const cleaned = modifier.replaceAll(HTML_COMMENT_PATTERN, '').trim();
    if (!cleaned.endsWith(':')) {
        return false;
    }
    const keyword = cleaned.slice(0, -1).toLowerCase();
    return rawModifiers.includes(keyword);
};

/**
 * 判断剥离前缀后的剩余模板名是否会触发引用修饰符、解析器函数或魔术字变量。
 */
const conflictsWithMagicWordOrModifier = (
    remainingEffective: string,
    modifier: string,
    config: Config,
): boolean => {
    const { parserFunction, variable, functionHook } = config;
    const [, , rawModifiers, substModifiers] = parserFunction;

    const asciiColonIndex = remainingEffective.indexOf(':');
    if (asciiColonIndex !== -1) {
        const modKeyword = remainingEffective.slice(0, asciiColonIndex).trim().toLowerCase();
        if (rawModifiers.includes(modKeyword) || substModifiers.includes(modKeyword)) {
            return true;
        }
    }

    const colonIndex = remainingEffective.search(MAGIC_WORD_COLON);
    if (colonIndex !== -1) {
        const isFullWidth = remainingEffective[colonIndex] === '：';
        const suffix = isFullWidth ? '：' : '';
        const beforeColon = remainingEffective.slice(0, colonIndex);
        const candidates = [beforeColon + suffix, beforeColon.trimEnd() + suffix];
        for (const candidate of candidates) {
            const canonical = getCanonicalMagicWord(candidate, parserFunction);
            if (
                canonical !== undefined &&
                (!('functionHook' in config) || functionHook.includes(canonical))
            ) {
                return true;
            }
        }
        return false;
    }

    if (isRawTransclusionModifier(modifier, rawModifiers)) {
        return false;
    }

    const canonical = getCanonicalMagicWord(remainingEffective, parserFunction);
    return canonical !== undefined && variable.includes(canonical);
};

/**
 * 校验给定候选词是否为当前 AST 站点配置下的模板命名空间（`ns === 10`）别名。
 */
const isTemplateNamespaceAlias = (token: Token, candidate: string): boolean => {
    const check = token.normalizeTitle(`${candidate}:X`, ALIAS_CHECK_DEFAULT_NS, {
        temporary: true,
    });
    return check.valid && check.ns === TEMPLATE_NS && check.main === 'X';
};

/**
 * 尝试剥离单个模板节点中冗余的模板命名空间前缀，成功修改时返回 `true`。
 */
const stripRedundantPrefix = (token: Token, config: Config): boolean => {
    if (!token.is('template')) {
        return false;
    }

    const nameToken = token.firstChild;
    const { childNodes } = nameToken;
    if (childNodes.length === 0) {
        return false;
    }

    let targetNode: AstText | undefined;
    let targetIndex = -1;
    for (let i = 0; i < childNodes.length; i++) {
        const child = childNodes[i];
        if (child === undefined) {
            continue;
        }
        if (child.type !== 'text' && child.type !== 'comment') {
            return false;
        }
        if (
            targetNode === undefined &&
            child.type === 'text' &&
            !WHITESPACE_ONLY.test(child.data)
        ) {
            targetNode = child;
            targetIndex = i;
        }
    }

    if (targetNode === undefined) {
        return false;
    }

    const match = PREFIX_PATTERN.exec(targetNode.data);
    if (match === null) {
        return false;
    }

    const leadingWs = match[1] ?? '';
    const nsCandidate = match[2] ?? '';
    if (nsCandidate.length === 0 || !isTemplateNamespaceAlias(token, nsCandidate)) {
        return false;
    }

    const nextTargetData = leadingWs + targetNode.data.slice(match[0].length);

    let originalText = '';
    let remainingText = '';
    for (let i = 0; i < childNodes.length; i++) {
        const child = childNodes[i];
        if (child?.type === 'text') {
            originalText += child.data;
            remainingText += i === targetIndex ? nextTargetData : child.data;
        }
    }

    const originalEffective = originalText.trim();
    const remainingEffective = remainingText.trim();
    if (
        remainingEffective.length === 0 ||
        remainingEffective.startsWith(':') ||
        remainingEffective.startsWith('/') ||
        remainingEffective.startsWith('../')
    ) {
        return false;
    }

    const beforeTitle = token.normalizeTitle(originalEffective, TEMPLATE_NS, {
        temporary: true,
        page: 'A/B',
    });
    const afterTitle = token.normalizeTitle(remainingEffective, TEMPLATE_NS, {
        temporary: true,
        page: 'A/B',
    });
    if (
        !beforeTitle.valid ||
        !afterTitle.valid ||
        beforeTitle.ns !== TEMPLATE_NS ||
        afterTitle.ns !== TEMPLATE_NS ||
        afterTitle.main !== beforeTitle.main ||
        afterTitle.title !== beforeTitle.title ||
        afterTitle.interwiki !== beforeTitle.interwiki ||
        afterTitle.fragment !== beforeTitle.fragment ||
        afterTitle.main.startsWith('/') ||
        afterTitle.main.startsWith('../')
    ) {
        return false;
    }

    if (conflictsWithMagicWordOrModifier(remainingEffective, token.modifier, config)) {
        return false;
    }

    if (nextTargetData.length > 0) {
        targetNode.replaceData(nextTargetData);
    } else {
        targetNode.remove();
    }
    return true;
};

/**
 * 剥离模板调用中冗余的模板命名空间前缀（例如将 `{{Template:Example}}` 化简为 `{{Example}}`）。
 *
 * **安全边界（`safe`）**：
 * - 通过当前 AST 绑定的 `Parser.config` 动态识别所有模板命名空间（`ns = 10`）别名
 *   （含大小写、下划线/空格变体及站点本地化/自定义别名），不硬编码站点别名；
 * - 同样支持带引用修饰符（如 `subst:`、`safesubst:`、`msg:`、`raw:`，保留修饰符本身）与
 *   冗余前导冒号（如 `{{:Template:Example}}` → `{{Example}}`）的写法；
 * - 最小改写：仅剥离前缀、冒号及冒号后紧邻的水平空白，保留原模板名大小写、下划线、外侧空白、换行与注释；
 * - 自动跳过动态/条件包含模板名、注释截断前缀、双前缀/其他命名空间冲突、主命名空间或子页面路径冲突、
 *   与引用修饰符/解析器函数/魔术字变量冲突的调用，以及 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、
 *   `<poem>`、`<math>` 与 HTML 注释内部。
 */
export const redundantTemplatePrefix = defineRule({
    meta: {
        id: RULE_ID,
        category: 'hygiene',
        safety: 'safe',
        phase: 'ast-fix',
        defaultEnabled: true,
    },
    run({ root }): boolean {
        const config = Parser.getConfig();
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (token.is('template') && stripRedundantPrefix(token, config)) {
                changed = true;
            }
            return true;
        });

        return changed;
    },
});
