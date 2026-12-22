import type { Config } from 'wikiparser-node';
import type { Token } from '../core/types.js';
import { TEMPLATE_NS } from './ast.js';

/** 模板名称匹配器：支持按当前站点规范化比对的字符串或正则表达式。 */
export type TemplateMatcher = string | RegExp;

/** 经预解析与无状态化处理后的模板匹配器列表。 */
export interface ParsedTemplateMatcherList {
    readonly strings: readonly string[];
    readonly regexes: readonly RegExp[];
}

/** 按当前 AST 站点配置编译后的模板黑白名单过滤器。 */
export interface CompiledTemplateFilter {
    readonly hasInclude: boolean;
    readonly hasExclude: boolean;
    readonly includeStrings: ReadonlySet<string>;
    readonly includeRegexes: readonly RegExp[];
    readonly excludeStrings: ReadonlySet<string>;
    readonly excludeRegexes: readonly RegExp[];
}

/** 清理引用修饰符中夹杂的 HTML 注释。 */
const HTML_COMMENT_PATTERN = /<!--[\s\S]*?(?:-->|$)/gu;

/** 匹配可能触发解析器函数的首个半角或全角冒号。 */
const MAGIC_WORD_COLON = /[:：]/u;

const isRegExp = (value: unknown): value is RegExp =>
    Object.prototype.toString.call(value) === '[object RegExp]';

const toStatelessRegExp = (pattern: RegExp): RegExp =>
    new RegExp(pattern.source, pattern.flags.replaceAll('g', '').replaceAll('y', ''));

/** 解析并校验 `include` / `exclude` 模板匹配器列表，非法值抛出 `TypeError`。 */
export const readTemplateMatcherList = (
    value: unknown,
    field: 'include' | 'exclude',
    ruleId: string,
): ParsedTemplateMatcherList => {
    if (value === undefined) {
        return { strings: [], regexes: [] };
    }
    if (!Array.isArray(value)) {
        throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${JSON.stringify(value)}`);
    }
    const strings: string[] = [];
    const regexes: RegExp[] = [];
    for (const item of value) {
        if (typeof item === 'string') {
            const trimmed = item.trim();
            if (trimmed.length === 0) {
                throw new TypeError(
                    `Invalid "${field}" entry for ${ruleId}: ${JSON.stringify(item)}`,
                );
            }
            strings.push(trimmed);
            continue;
        }
        if (isRegExp(item)) {
            regexes.push(toStatelessRegExp(item));
            continue;
        }
        throw new TypeError(`Invalid "${field}" entry for ${ruleId}: ${JSON.stringify(item)}`);
    }
    return { strings, regexes };
};

/** 依据当前 AST 绑定的站点配置规范化模板标题。 */
export const normalizeTemplateTitle = (root: Token, rawName: string): string => {
    const title = root.normalizeTitle(rawName, TEMPLATE_NS, { temporary: true });
    return title.valid ? title.title : rawName;
};

const getRegexCandidates = (root: Token, templateName: string): readonly string[] => {
    const title = root.normalizeTitle(templateName, TEMPLATE_NS, { temporary: true });
    if (title.valid && title.ns === TEMPLATE_NS) {
        const underscored = title.main.replaceAll(' ', '_');
        return underscored === title.main
            ? [title.main, templateName]
            : [title.main, underscored, templateName];
    }
    const spaced = templateName.replaceAll('_', ' ');
    return spaced === templateName ? [templateName] : [templateName, spaced];
};

/** 判断模板规范名 `templateName` 是否命中任意字符串集合或正则匹配器。 */
const matchesTemplateMatcher = (
    root: Token,
    templateName: string,
    strings: ReadonlySet<string>,
    regexes: readonly RegExp[],
): boolean => {
    if (strings.has(templateName)) {
        return true;
    }
    if (regexes.length === 0) {
        return false;
    }
    const candidates = getRegexCandidates(root, templateName);
    return regexes.some(re => candidates.some(candidate => re.test(candidate)));
};

/** 判断预解析后的匹配器列表是否包含任意过滤条件。 */
export const hasTemplateMatchers = (list: ParsedTemplateMatcherList): boolean =>
    list.strings.length > 0 || list.regexes.length > 0;

/** 将预解析的 `include` / `exclude` 列表按当前 AST 站点配置编译为可复用的过滤器。 */
export const compileTemplateFilter = (
    root: Token,
    include: ParsedTemplateMatcherList,
    exclude: ParsedTemplateMatcherList,
): CompiledTemplateFilter => ({
    hasInclude: hasTemplateMatchers(include),
    hasExclude: hasTemplateMatchers(exclude),
    includeStrings: new Set(include.strings.map(name => normalizeTemplateTitle(root, name))),
    includeRegexes: include.regexes,
    excludeStrings: new Set(exclude.strings.map(name => normalizeTemplateTitle(root, name))),
    excludeRegexes: exclude.regexes,
});

/**
 * 判断模板规范名是否通过黑白名单过滤：
 * - 若配置了白名单（`include`），须命中白名单；
 * - 若配置了黑名单（`exclude`），不得命中黑名单（黑名单优先于白名单）。
 */
export const isTemplateAllowed = (
    root: Token,
    templateName: string,
    filter: CompiledTemplateFilter,
): boolean => {
    if (
        filter.hasInclude &&
        !matchesTemplateMatcher(root, templateName, filter.includeStrings, filter.includeRegexes)
    ) {
        return false;
    }
    if (
        filter.hasExclude &&
        matchesTemplateMatcher(root, templateName, filter.excludeStrings, filter.excludeRegexes)
    ) {
        return false;
    }
    return true;
};

/** 依据当前解析配置查找魔术字或解析器函数的规范名（canonical name）。 */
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

/** 判断模板引用修饰符是否属于指定类别（如 `raw`/`msg` 或 `subst`/`safesubst` 及其站点本地化别名）。 */
export const hasTransclusionModifier = (
    modifier: string,
    allowedModifiers: readonly string[],
): boolean => {
    if (modifier.length === 0) {
        return false;
    }
    const cleaned = modifier.replaceAll(HTML_COMMENT_PATTERN, '').trim();
    if (!cleaned.endsWith(':')) {
        return false;
    }
    const keyword = cleaned.slice(0, -1).toLowerCase();
    return allowedModifiers.includes(keyword);
};

/**
 * 校验两个模板名在当前 AST 站点配置下是否指向完全相同的有效页面标题。
 *
 * 传入 `requireTemplateNs: true` 时额外要求两者均位于模板命名空间（`ns === 10`）
 * 且非相对子页面路径。
 */
export const isEquivalentTemplateTitle = (
    token: Token,
    originalEffective: string,
    nextEffective: string,
    requireTemplateNs = false,
): boolean => {
    if (nextEffective.length === 0) {
        return false;
    }
    const beforeTitle = token.normalizeTitle(originalEffective, TEMPLATE_NS, {
        temporary: true,
        page: 'A/B',
    });
    const afterTitle = token.normalizeTitle(nextEffective, TEMPLATE_NS, {
        temporary: true,
        page: 'A/B',
    });
    if (
        !beforeTitle.valid ||
        !afterTitle.valid ||
        afterTitle.ns !== beforeTitle.ns ||
        afterTitle.main !== beforeTitle.main ||
        afterTitle.title !== beforeTitle.title ||
        afterTitle.interwiki !== beforeTitle.interwiki ||
        afterTitle.fragment !== beforeTitle.fragment
    ) {
        return false;
    }
    if (requireTemplateNs) {
        return (
            beforeTitle.ns === TEMPLATE_NS &&
            !afterTitle.main.startsWith('/') &&
            !afterTitle.main.startsWith('../')
        );
    }
    return true;
};

/**
 * 判断改写后的有效模板名是否会触发引用修饰符、解析器函数或魔术字变量。
 */
export const conflictsWithMagicWordOrModifier = (
    effectiveName: string,
    modifier: string,
    config: Config,
): boolean => {
    const { parserFunction, variable, functionHook } = config;
    const [, , rawModifiers, substModifiers] = parserFunction;

    const asciiColonIndex = effectiveName.indexOf(':');
    if (asciiColonIndex !== -1) {
        const modKeyword = effectiveName.slice(0, asciiColonIndex).trim().toLowerCase();
        if (rawModifiers.includes(modKeyword) || substModifiers.includes(modKeyword)) {
            return true;
        }
    }

    const colonIndex = effectiveName.search(MAGIC_WORD_COLON);
    if (colonIndex !== -1) {
        const isFullWidth = effectiveName[colonIndex] === '：';
        const suffix = isFullWidth ? '：' : '';
        const beforeColon = effectiveName.slice(0, colonIndex);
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

    if (hasTransclusionModifier(modifier, rawModifiers)) {
        return false;
    }

    const canonical = getCanonicalMagicWord(effectiveName, parserFunction);
    return canonical !== undefined && variable.includes(canonical);
};
