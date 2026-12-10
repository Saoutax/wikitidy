import Parser from 'wikiparser-node';
import type { Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import type { AstChild } from '../../utils/ast.js';
import {
    isAsciiWhitespaceOnly,
    isProtectedContentNode,
    TEMPLATE_NS,
    walkTokens,
} from '../../utils/ast.js';
import { readBooleanOption, readEnumOption } from '../../utils/options.js';
import type {
    CompiledTemplateFilter,
    ParsedTemplateMatcherList,
    TemplateMatcher,
} from '../../utils/template.js';
import {
    compileTemplateFilter,
    conflictsWithMagicWordOrModifier,
    hasTemplateMatchers,
    isTemplateAllowed,
    readTemplateMatcherList,
} from '../../utils/template.js';

const RULE_ID = 'style/template-name';
const FIRST_LETTER_VALUES = ['upper', 'lower', 'preserve'] as const;
const SEPARATOR_VALUES = ['space', 'underscore', 'preserve'] as const;

/** 校验命名空间别名时使用的两个非主命名空间默认值，可同时避开跨维基匹配并区分 `ns = 1`。 */
const NS_CHECK_PRIMARY = 1;
const NS_CHECK_FALLBACK = 2;

const LEADING_WS_OR_NL = /^[ \t\n]*/u;
const TRAILING_WS_OR_NL = /[ \t\n]*$/u;
const LEADING_GAP = /^[ \t\n_]*/u;
const TRAILING_GAP = /[ \t\n_]*$/u;
const LEADING_HORIZONTAL_WS = /^[ \t]*/u;
const ASCII_LETTER = /^[A-Za-z]$/u;
const SEPARATOR_RUN = /[ _]+/gu;

type AstText = Extract<AstChild, { readonly type: 'text' }>;

/** 模板名称首字母大小写风格。 */
export type TemplateNameFirstLetter = (typeof FIRST_LETTER_VALUES)[number];

/** 模板名称内部空格与下划线的统一风格。 */
export type TemplateNameSeparator = (typeof SEPARATOR_VALUES)[number];

/** `style/template-name` 规则的配置选项。 */
export interface TemplateNameOptions {
    /**
     * 模板名主体首字母大小写风格，默认为 `'upper'`：
     * - `'upper'`：首字母大写（如 `{{foo}}` → `{{Foo}}`）；
     * - `'lower'`：首字母小写（如 `{{Foo}}` → `{{foo}}`）；
     * - `'preserve'`：保留原有首字母大小写。
     *
     * 为避免非 ASCII 字符在不同 MediaWiki 站点语言或 Unicode 版本间出现大小写映射分歧，
     * 仅对 ASCII 字母（`A`–`Z` / `a`–`z`）生效，且仅在当前站点配置允许首字母大小写等价
     * 及转换前后指向同一规范标题时执行；否则保留原首字母以保持安全。
     */
    readonly firstLetter?: TemplateNameFirstLetter;
    /**
     * 模板名主体中下划线与空格的统一风格，默认为 `'space'`：
     * - `'space'`：将下划线 `_` 转换为空格；
     * - `'underscore'`：将空格转换为下划线 `_`；
     * - `'preserve'`：保留原有下划线或空格字符。
     */
    readonly separator?: TemplateNameSeparator;
    /**
     * 是否将名称主体内部连续的空格或下划线折叠为单个分隔符，默认为 `true`。
     * - `separator` 为 `'space'` 时折叠为单个空格；
     * - `separator` 为 `'underscore'` 时折叠为单个下划线；
     * - `separator` 为 `'preserve'` 时按连续段的首个字符折叠。
     */
    readonly collapseSpaces?: boolean;
    /**
     * 是否修剪名称外侧多余的水平空白与主体首尾冗余的下划线，默认为 `true`。
     * 保留名称前后既有的换行符及换行后用于多行布局的缩进。
     */
    readonly trim?: boolean;
    /**
     * 允许参与格式化的模板白名单；为空或未指定时不限制。
     * 与 `exclude` 同时配置时，仅格式化「命中 `include` 且未命中 `exclude`」的模板。
     */
    readonly include?: readonly TemplateMatcher[];
    /** 排除格式化的模板黑名单；优先于 `include` 生效。 */
    readonly exclude?: readonly TemplateMatcher[];
}

interface ResolvedOptions {
    readonly firstLetter: TemplateNameFirstLetter;
    readonly separator: TemplateNameSeparator;
    readonly collapseSpaces: boolean;
    readonly trim: boolean;
    readonly include: ParsedTemplateMatcherList;
    readonly exclude: ParsedTemplateMatcherList;
}

interface PrefixSplitResult {
    readonly leadingPrefixGap: string;
    readonly prefixPart: string;
    readonly mainRaw: string;
    readonly isRelativeSubpage: boolean;
}

const parseOptions = (options: RuleOptions): ResolvedOptions => ({
    firstLetter: readEnumOption(
        options.firstLetter,
        'firstLetter',
        RULE_ID,
        FIRST_LETTER_VALUES,
        'upper',
    ),
    separator: readEnumOption(options.separator, 'separator', RULE_ID, SEPARATOR_VALUES, 'space'),
    collapseSpaces: readBooleanOption(options.collapseSpaces, 'collapseSpaces', RULE_ID, true),
    trim: readBooleanOption(options.trim, 'trim', RULE_ID, true),
    include: readTemplateMatcherList(options.include, 'include', RULE_ID),
    exclude: readTemplateMatcherList(options.exclude, 'exclude', RULE_ID),
});

/**
 * 格式化名称前导空白/下划线间隙：
 * - `trim: false` 时完整保留；
 * - `trim: true` 且不含换行时清空；
 * - `trim: true` 且含换行时保留从首个换行起到最后一个换行及其后的纯水平缩进（剥离多余下划线与换行前空白）。
 */
const formatLeadingGap = (gap: string, trim: boolean): string => {
    if (!trim) {
        return gap;
    }
    const firstNl = gap.indexOf('\n');
    if (firstNl === -1) {
        return '';
    }
    const lastNl = gap.lastIndexOf('\n');
    const afterLastNl = gap.slice(lastNl + 1);
    const indent = LEADING_HORIZONTAL_WS.exec(afterLastNl)?.[0] ?? '';
    return gap.slice(firstNl, lastNl + 1) + indent;
};

/**
 * 格式化名称尾随空白/下划线间隙：
 * - `trim: false` 时完整保留；
 * - `trim: true` 且不含换行时清空；
 * - `trim: true` 且含换行时移除首个换行前的多余水平空白与下划线，保留换行及其后缩进。
 */
const formatTrailingGap = (gap: string, trim: boolean): string => {
    if (!trim) {
        return gap;
    }
    const firstNl = gap.indexOf('\n');
    if (firstNl === -1) {
        return '';
    }
    return gap.slice(firstNl);
};

/**
 * 通过当前 AST 绑定的站点配置校验 `rawNs` 是否为合法的非主命名空间别名，
 * 若合法则返回其命名空间 ID（兼容 `tidyAst` 每 AST 自定义配置）。
 */
const resolveNamespaceByToken = (token: Token, rawNs: string): number | undefined => {
    const check1 = token.normalizeTitle(`${rawNs}:X`, NS_CHECK_PRIMARY, { temporary: true });
    if (!check1.valid || check1.main !== 'X') {
        return undefined;
    }
    if (check1.ns !== NS_CHECK_PRIMARY) {
        return check1.ns !== 0 ? check1.ns : undefined;
    }
    const check2 = token.normalizeTitle(`${rawNs}:X`, NS_CHECK_FALLBACK, { temporary: true });
    return check2.valid && check2.main === 'X' && check2.ns === NS_CHECK_PRIMARY
        ? NS_CHECK_PRIMARY
        : undefined;
};

/**
 * 依据当前 AST 绑定的站点配置识别并拆分显式前导冒号与命名空间前缀（保留原样）。
 */
const splitNamespacePrefix = (token: Token, titlePart: string): PrefixSplitResult => {
    if (titlePart.startsWith('../') || titlePart.startsWith('/')) {
        return {
            leadingPrefixGap: '',
            prefixPart: '',
            mainRaw: titlePart,
            isRelativeSubpage: true,
        };
    }

    let leadingPrefixGap = '';
    let leadingColonPrefix = '';
    let rest = titlePart;

    const leadingGapBeforeColon = LEADING_GAP.exec(rest)?.[0] ?? '';
    if (rest.slice(leadingGapBeforeColon.length).startsWith(':')) {
        leadingPrefixGap = leadingGapBeforeColon;
        leadingColonPrefix = ':';
        rest = rest.slice(leadingGapBeforeColon.length + 1);
    }

    const afterLeadingColonWs = LEADING_WS_OR_NL.exec(rest)?.[0] ?? '';
    const afterColon = rest.slice(afterLeadingColonWs.length);
    const colonIdx = afterColon.indexOf(':');

    if (colonIdx !== -1) {
        const rawNs = afterColon.slice(0, colonIdx);
        if (rawNs.trim().length > 0 && resolveNamespaceByToken(token, rawNs) !== undefined) {
            return {
                leadingPrefixGap,
                prefixPart: `${leadingColonPrefix}${afterLeadingColonWs}${rawNs}:`,
                mainRaw: afterColon.slice(colonIdx + 1),
                isRelativeSubpage: false,
            };
        }
    }

    return {
        leadingPrefixGap,
        prefixPart: leadingColonPrefix,
        mainRaw: afterLeadingColonWs + afterColon,
        isRelativeSubpage: false,
    };
};

/** 按 `separator` 与 `collapseSpaces` 格式化名称主体内部的空格与下划线。 */
const formatSeparators = (
    body: string,
    separator: TemplateNameSeparator,
    collapseSpaces: boolean,
): string => {
    if (separator === 'space') {
        return collapseSpaces ? body.replaceAll(SEPARATOR_RUN, ' ') : body.replaceAll('_', ' ');
    }
    if (separator === 'underscore') {
        return collapseSpaces ? body.replaceAll(SEPARATOR_RUN, '_') : body.replaceAll(' ', '_');
    }
    if (collapseSpaces) {
        return body.replaceAll(SEPARATOR_RUN, (match) => match[0] ?? match);
    }
    return body;
};

/**
 * 转换名称主体首字符大小写。
 *
 * 为避免非 ASCII 字符在 MediaWiki 各站点语言覆写（如 `UcfirstOverrides`、格鲁吉亚语、土耳其语等）
 * 与 JavaScript 大小写映射之间产生语义分歧，仅对 ASCII 字母（`A`–`Z` / `a`–`z`）执行转换。
 */
const transformFirstLetter = (body: string, mode: TemplateNameFirstLetter): string => {
    if (mode === 'preserve' || body.length === 0) {
        return body;
    }
    const firstChar = body.slice(0, 1);
    if (!ASCII_LETTER.test(firstChar)) {
        return body;
    }
    const transformed = mode === 'upper' ? firstChar.toUpperCase() : firstChar.toLowerCase();
    if (transformed === firstChar) {
        return body;
    }
    return transformed + body.slice(1);
};

/** 校验改写前后标题在 MediaWiki 语义上是否完全等价且不触发魔术字/修饰符冲突。 */
const isSafeTemplateNameRewrite = (
    token: Token,
    modifier: string,
    originalEffective: string,
    nextEffective: string,
    config: Config,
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
    return !conflictsWithMagicWordOrModifier(nextEffective, modifier, config);
};

/**
 * 尝试格式化单个普通模板的名称节点，实际修改时返回 `true`。
 */
const formatTemplateName = (token: Token, opts: ResolvedOptions, config: Config): boolean => {
    if (!token.is('template')) {
        return false;
    }

    const nameToken = token.firstChild;
    const { childNodes } = nameToken;
    if (childNodes.length === 0) {
        return false;
    }

    let allText = true;
    let targetNode: AstText | undefined;
    let targetIndex = -1;

    for (let i = 0; i < childNodes.length; i++) {
        const child = childNodes[i];
        if (child === undefined) {
            continue;
        }
        if (child.type !== 'text') {
            allText = false;
            if (child.type !== 'comment') {
                return false;
            }
            continue;
        }
        if (!isAsciiWhitespaceOnly(child.data)) {
            if (targetNode !== undefined && !allText) {
                // 注释穿插在有效名称文本之间，保守跳过。
                return false;
            }
            if (targetNode === undefined) {
                targetNode = child;
                targetIndex = i;
            }
        }
    }

    if (targetNode === undefined) {
        return false;
    }

    const raw = allText ? nameToken.toString() : targetNode.data;

    const leadingOuter = LEADING_WS_OR_NL.exec(raw)?.[0] ?? '';
    const afterLeading = raw.slice(leadingOuter.length);
    const trailingOuter = TRAILING_WS_OR_NL.exec(afterLeading)?.[0] ?? '';
    const core = afterLeading.slice(0, afterLeading.length - trailingOuter.length);
    if (core.length === 0) {
        return false;
    }

    const hashIdx = core.indexOf('#');
    const titlePart = hashIdx === -1 ? core : core.slice(0, hashIdx);
    const fragmentPart = hashIdx === -1 ? '' : core.slice(hashIdx);
    if (titlePart.length === 0) {
        return false;
    }

    const { leadingPrefixGap, prefixPart, mainRaw, isRelativeSubpage } = splitNamespacePrefix(
        token,
        titlePart,
    );

    const mainLeadingGap = LEADING_GAP.exec(mainRaw)?.[0] ?? '';
    const afterMainLeading = mainRaw.slice(mainLeadingGap.length);
    const mainTrailingGap = TRAILING_GAP.exec(afterMainLeading)?.[0] ?? '';
    const mainBody = afterMainLeading.slice(0, afterMainLeading.length - mainTrailingGap.length);
    if (mainBody.length === 0) {
        return false;
    }

    const formattedLeadingOuter = formatLeadingGap(leadingOuter, opts.trim);
    const formattedLeadingPrefixGap = formatLeadingGap(leadingPrefixGap, opts.trim);
    const formattedTrailingOuter = formatTrailingGap(trailingOuter, opts.trim);
    const formattedMainLeading = formatLeadingGap(mainLeadingGap, opts.trim);
    const formattedMainTrailing = formatTrailingGap(mainTrailingGap, opts.trim);

    const bodyWithSep = formatSeparators(mainBody, opts.separator, opts.collapseSpaces);
    const bodyWithCase = isRelativeSubpage
        ? bodyWithSep
        : transformFirstLetter(bodyWithSep, opts.firstLetter);

    const buildCandidate = (body: string): string =>
        `${formattedLeadingOuter}${formattedLeadingPrefixGap}${prefixPart}${formattedMainLeading}${body}${formattedMainTrailing}${fragmentPart}${formattedTrailingOuter}`;

    const candidateWithCase = buildCandidate(bodyWithCase);
    const candidateWithoutCase =
        bodyWithCase === bodyWithSep ? candidateWithCase : buildCandidate(bodyWithSep);

    if (candidateWithCase === raw && candidateWithoutCase === raw) {
        return false;
    }

    const buildEffectiveText = (replacement: string): string => {
        if (allText) {
            return replacement.trim();
        }
        let combined = '';
        for (let i = 0; i < childNodes.length; i++) {
            const child = childNodes[i];
            if (child?.type === 'text') {
                combined += i === targetIndex ? replacement : child.data;
            }
        }
        return combined.trim();
    };

    const originalEffective = buildEffectiveText(raw);

    let chosen: string | undefined;
    if (
        candidateWithCase !== raw &&
        isSafeTemplateNameRewrite(
            token,
            token.modifier,
            originalEffective,
            buildEffectiveText(candidateWithCase),
            config,
        )
    ) {
        chosen = candidateWithCase;
    } else if (
        candidateWithoutCase !== candidateWithCase &&
        candidateWithoutCase !== raw &&
        isSafeTemplateNameRewrite(
            token,
            token.modifier,
            originalEffective,
            buildEffectiveText(candidateWithoutCase),
            config,
        )
    ) {
        chosen = candidateWithoutCase;
    }

    if (chosen === undefined) {
        return false;
    }

    if (allText) {
        const [first] = childNodes;
        if (first?.type === 'text') {
            for (let i = childNodes.length - 1; i >= 1; i--) {
                childNodes[i]?.remove();
            }
            first.replaceData(chosen);
            return true;
        }
        return false;
    }

    targetNode.replaceData(chosen);
    return true;
};

/**
 * 格式化普通模板调用的名称写法（首字母大小写、下划线/空格统一、连续分隔符折叠与水平空白修剪）。
 *
 * **安全边界（`safe`）**：
 * - 默认关闭（`defaultEnabled: false`），作为偏主观的命名风格规则须在 `rules` 中显式开启；
 * - 仅处理普通模板（排除 `{{#invoke:...}}` 与解析器函数/魔术字），支持带引用修饰符（如 `subst:`、`safesubst:`、
 *   `msg:`、`raw:`）与显式命名空间前缀（保留前缀与前导冒号原样，仅格式化冒号后的页面主体名）；
 * - 仅对 ASCII 字母（`A`–`Z` / `a`–`z`）执行首字母大小写转换（非 ASCII 字符保持原样以规避跨站点/跨版本
 *   `ucfirst` 分歧），并严格尊重当前站点配置的 `capitalLinks` 与固定首字母大写命名空间，
 *   改写前通过标题规范化等价校验与魔术字/引用修饰符冲突检测双重兜底；
 * - 保留模板名前后的多行换行与缩进结构，自动跳过动态模板名、注释穿插在名称内部的写法，
 *   以及 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 与 HTML 注释内部。
 */
export const templateName = defineRule<TemplateNameOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        // 早于 `style/template-layout`（5），确保先规范模板名称再执行多行排版，维持单遍幂等。
        order: 0,
        defaultEnabled: false,
    },
    parseOptions: (options): unknown => parseOptions(options),
    run({ root, options, parsedOptions }): boolean {
        const opts = (parsedOptions as ResolvedOptions | undefined) ?? parseOptions(options);
        const config = Parser.getConfig();
        const hasFilters = hasTemplateMatchers(opts.include) || hasTemplateMatchers(opts.exclude);
        let templateFilter: CompiledTemplateFilter | undefined;
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (!token.is('template')) {
                return true;
            }

            if (hasFilters) {
                templateFilter ??= compileTemplateFilter(root, opts.include, opts.exclude);
                if (!isTemplateAllowed(root, token.name, templateFilter)) {
                    // 跳过当前模板，但继续遍历其参数中的嵌套子模板。
                    return true;
                }
            }

            if (formatTemplateName(token, opts, config)) {
                changed = true;
            }
            return true;
        });

        return changed;
    },
});
