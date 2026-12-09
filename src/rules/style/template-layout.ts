import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';
import { countCodePoints, getEastAsianDisplayWidth } from '../../utils/display-width.js';

const RULE_ID = 'style/template-layout';

/** 模板参数排版风格预设。 */
export type TemplateLayoutStyle = 'spaced' | 'aligned' | 'compact';

/** 对齐模式下参数键名宽度的计算口径。 */
export type TemplateKeyWidthMode = 'east-asian' | 'code-point';

/** 模板名称匹配器：支持按当前站点规范化比对的字符串或正则表达式。 */
export type TemplateMatcher = string | RegExp;

/** `style/template-layout` 规则的配置选项。 */
export interface TemplateLayoutOptions {
    /**
     * 触发多行排版的最小参数总数（含匿名参数，须为 `>= 1` 的整数），默认为 `6`。
     * 参数数少于该阈值的模板保持原样不动。
     */
    readonly minParams?: number;
    /**
     * 排版格式预设，默认为 `'spaced'`：
     * - `'spaced'`：分隔符前后默认各 1 个空格（`|a = 1`）；
     * - `'aligned'`：按模板内最长键名对齐分隔符起始位置（`|a  = 1` / `|bc = 2`）；
     * - `'compact'`：分隔符前后默认无空格（`|a=1`）。
     *
     * 可通过 `spaceBeforeSeparator` / `spaceAfterSeparator` 覆写预设默认空格数。
     */
    readonly style?: TemplateLayoutStyle;
    /**
     * 对齐模式下参数键名宽度的计算口径，默认为 `'east-asian'`
     * （CJK 与全角字符计 2 列、半角计 1 列）；也可切换为 `'code-point'`。
     */
    readonly keyWidthMode?: TemplateKeyWidthMode;
    /**
     * 允许参与排版的模板白名单；为空或未指定时不限制。
     * 与 `exclude` 同时配置时，仅排版「命中 `include` 且未命中 `exclude`」的模板。
     */
    readonly include?: readonly TemplateMatcher[];
    /** 排除排版的模板黑名单；优先于 `include` 生效。 */
    readonly exclude?: readonly TemplateMatcher[];
    /**
     * 除原生 `=` 之外额外识别的全局键值分隔符列表（如 `['::']`），默认为空数组。
     * MediaWiki 原生 `=` 命名参数始终生效，无需也不应在此重复指定。
     */
    readonly customSeparators?: readonly string[];
    /**
     * 按模板名单独覆写额外自定义分隔符（键为模板名，按当前站点规则规范化；
     * 值为单个分隔符或分隔符数组，传入空数组 `[]` 可为特定模板关闭全局 `customSeparators`）。
     */
    readonly templateCustomSeparators?: Readonly<Record<string, string | readonly string[]>>;
    /**
     * 是否允许包含普通匿名参数（既非原生 `=` 命名参数也未命中自定义分隔符）的模板参与排版，默认为 `false`。
     * 为 `false` 时跳过含普通匿名参数的模板；为 `true` 时普通匿名参数独占一行且保留内部空白。
     */
    readonly allowAnonymous?: boolean;
    /** 每个参数管道符 `|` 前的缩进空格数（须为 `>= 0` 的整数），默认为 `0`。 */
    readonly pipeIndent?: number;
    /** 管道符 `|` 后是否保留单个空格（如 `| a = 1`；对普通匿名参数不生效），默认为 `false`。 */
    readonly spaceAfterPipe?: boolean;
    /**
     * 分隔符前的空格数（须为 `>= 0` 的整数）；在 `'aligned'` 模式下表示最长键名与分隔符之间的最小间隔。
     * 未指定时随 `style` 取默认值：`'compact'` 为 `0`，`'spaced'` 与 `'aligned'` 为 `1`。
     */
    readonly spaceBeforeSeparator?: number;
    /**
     * 分隔符后的空格数（须为 `>= 0` 的整数）。
     * 未指定时随 `style` 取默认值：`'compact'` 为 `0`，`'spaced'` 与 `'aligned'` 为 `1`。
     */
    readonly spaceAfterSeparator?: number;
    /** 参数值为空时是否在分隔符后保留 `spaceAfterSeparator` 个尾随空格，默认为 `false`。 */
    readonly trailingSpaceOnEmptyValue?: boolean;
    /** 模板结束符 `}}` 是否独占一行，默认为 `true`（为 `false` 时紧贴最后一个参数末尾）。 */
    readonly closingNewline?: boolean;
}

interface ResolvedOptions {
    readonly minParams: number;
    readonly style: TemplateLayoutStyle;
    readonly keyWidthMode: TemplateKeyWidthMode;
    readonly includeStrings: readonly string[];
    readonly includeRegexes: readonly RegExp[];
    readonly excludeStrings: readonly string[];
    readonly excludeRegexes: readonly RegExp[];
    readonly customSeparators: readonly string[];
    readonly templateCustomSeparators: ReadonlyArray<readonly [string, readonly string[]]>;
    readonly allowAnonymous: boolean;
    readonly pipeIndent: string;
    readonly spaceAfterPipe: boolean;
    readonly spaceBeforeSeparator: number;
    readonly spaceAfterSeparator: number;
    readonly trailingSpaceOnEmptyValue: boolean;
    readonly closingNewline: boolean;
}

type AstChild = Token['childNodes'][number];
type AstText = Extract<AstChild, { readonly type: 'text' }>;

interface ParamToken extends Token {
    readonly anon: boolean;
    readonly firstChild: Token;
    readonly lastChild: Token;
}

type AnalyzedParam =
    | {
          readonly kind: 'ast-equal';
          readonly param: ParamToken;
          readonly keyWidth: number;
      }
    | {
          readonly kind: 'custom';
          readonly param: ParamToken;
          readonly sep: string;
          readonly sepNode: AstText;
          readonly sepOffset: number;
          readonly keyWidth: number;
      }
    | {
          readonly kind: 'anonymous';
          readonly param: ParamToken;
      }
    | {
          readonly kind: 'multiline-key';
      };

/** MediaWiki 默认模板命名空间 ID（核心固定标准常量）。 */
const TEMPLATE_NS = 10;

/** 按行解析内容的扩展标签，内部将模板拆成多行会直接破坏标签语法。 */
const LINE_BASED_EXT_TAGS: ReadonlySet<string> = new Set([
    'gallery',
    'imagemap',
    'charinsert',
    'inputbox',
]);

/** 单行语境或属性/键名元容器，跳过其内部嵌套模板的多行展开。 */
const SINGLE_LINE_CONTAINER_TYPES: ReadonlySet<string> = new Set([
    'heading',
    'link-target',
    'ext-link',
    'free-ext-link',
    'template-name',
    'parameter-key',
    'html-attrs',
    'ext-attrs',
    'table-attrs',
    'translate-attr',
]);

const HORIZONTAL_WS_ONLY = /^[ \t]*$/u;
const ALL_ASCII_WS_OR_NL = /^[ \t\n]*$/u;
const LEADING_WS_OR_NL = /^[ \t\n]+/u;
const TRAILING_WS_OR_NL = /[ \t\n]+$/u;
const LEADING_HORIZONTAL_WS = /^[ \t]+/u;
const TRAILING_NL_AND_INDENT = /\n[ \t]*$/u;
const HAS_WHITESPACE = /\s/u;

const isRegExp = (value: unknown): value is RegExp =>
    Object.prototype.toString.call(value) === '[object RegExp]';

const toStatelessRegExp = (pattern: RegExp): RegExp =>
    new RegExp(pattern.source, pattern.flags.replaceAll('g', '').replaceAll('y', ''));

const readMinParams = (value: unknown): number => {
    if (value === undefined) {
        return 6;
    }
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1) {
        return value;
    }
    throw new TypeError(`Invalid "minParams" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readStyle = (value: unknown): TemplateLayoutStyle => {
    if (value === undefined) {
        return 'spaced';
    }
    if (value === 'spaced' || value === 'aligned' || value === 'compact') {
        return value;
    }
    throw new TypeError(`Invalid "style" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readKeyWidthMode = (value: unknown): TemplateKeyWidthMode => {
    if (value === undefined) {
        return 'east-asian';
    }
    if (value === 'east-asian' || value === 'code-point') {
        return value;
    }
    throw new TypeError(`Invalid "keyWidthMode" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readBoolean = (value: unknown, field: string, fallback: boolean): boolean => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value === 'boolean') {
        return value;
    }
    throw new TypeError(`Invalid "${field}" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readSpaceCount = (value: unknown, field: string, fallback: number): number => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
        return value;
    }
    throw new TypeError(`Invalid "${field}" option for ${RULE_ID}: ${JSON.stringify(value)}`);
};

const readMatcherList = (
    value: unknown,
    field: 'include' | 'exclude',
): { readonly strings: readonly string[]; readonly regexes: readonly RegExp[] } => {
    if (value === undefined) {
        return { strings: [], regexes: [] };
    }
    if (!Array.isArray(value)) {
        throw new TypeError(`Invalid "${field}" option for ${RULE_ID}: ${JSON.stringify(value)}`);
    }
    const strings: string[] = [];
    const regexes: RegExp[] = [];
    for (const item of value) {
        if (typeof item === 'string') {
            const trimmed = item.trim();
            if (trimmed.length === 0) {
                throw new TypeError(
                    `Invalid "${field}" entry for ${RULE_ID}: ${JSON.stringify(item)}`,
                );
            }
            strings.push(trimmed);
            continue;
        }
        if (isRegExp(item)) {
            regexes.push(toStatelessRegExp(item));
            continue;
        }
        throw new TypeError(`Invalid "${field}" entry for ${RULE_ID}: ${JSON.stringify(item)}`);
    }
    return { strings, regexes };
};

const validateCustomSeparator = (value: unknown, field: string): string => {
    if (typeof value !== 'string' || value.length === 0 || HAS_WHITESPACE.test(value)) {
        throw new TypeError(`Invalid "${field}" entry for ${RULE_ID}: ${JSON.stringify(value)}`);
    }
    if (value.includes('=') || value.includes('|')) {
        throw new TypeError(
            `Invalid "${field}" entry for ${RULE_ID}: ${JSON.stringify(value)} cannot contain "=" or "|" ("=" is always supported natively).`,
        );
    }
    return value;
};

const readCustomSeparatorArray = (value: unknown, field: string): readonly string[] => {
    if (!Array.isArray(value)) {
        throw new TypeError(`Invalid "${field}" option for ${RULE_ID}: ${JSON.stringify(value)}`);
    }
    const result: string[] = [];
    const seen = new Set<string>();
    for (const item of value) {
        const sep = validateCustomSeparator(item, field);
        if (!seen.has(sep)) {
            seen.add(sep);
            result.push(sep);
        }
    }
    return result;
};

const readCustomSeparators = (value: unknown): readonly string[] => {
    if (value === undefined) {
        return [];
    }
    return readCustomSeparatorArray(value, 'customSeparators');
};

const readTemplateCustomSeparators = (
    value: unknown,
): ReadonlyArray<readonly [string, readonly string[]]> => {
    if (value === undefined) {
        return [];
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new TypeError(
            `Invalid "templateCustomSeparators" option for ${RULE_ID}: ${JSON.stringify(value)}`,
        );
    }
    const entries: Array<readonly [string, readonly string[]]> = [];
    for (const [rawName, rawSeps] of Object.entries(value)) {
        const trimmedName = rawName.trim();
        if (trimmedName.length === 0) {
            throw new TypeError(
                `Invalid "templateCustomSeparators" key for ${RULE_ID}: ${JSON.stringify(rawName)}`,
            );
        }
        if (typeof rawSeps === 'string') {
            entries.push([
                trimmedName,
                [validateCustomSeparator(rawSeps, 'templateCustomSeparators')],
            ]);
            continue;
        }
        entries.push([trimmedName, readCustomSeparatorArray(rawSeps, 'templateCustomSeparators')]);
    }
    return entries;
};

const readOptions = (options: RuleOptions): ResolvedOptions => {
    const style = readStyle(options.style);
    const defaultSpace = style === 'compact' ? 0 : 1;
    const include = readMatcherList(options.include, 'include');
    const exclude = readMatcherList(options.exclude, 'exclude');

    return {
        minParams: readMinParams(options.minParams),
        style,
        keyWidthMode: readKeyWidthMode(options.keyWidthMode),
        includeStrings: include.strings,
        includeRegexes: include.regexes,
        excludeStrings: exclude.strings,
        excludeRegexes: exclude.regexes,
        customSeparators: readCustomSeparators(options.customSeparators),
        templateCustomSeparators: readTemplateCustomSeparators(options.templateCustomSeparators),
        allowAnonymous: readBoolean(options.allowAnonymous, 'allowAnonymous', false),
        pipeIndent: ' '.repeat(readSpaceCount(options.pipeIndent, 'pipeIndent', 0)),
        spaceAfterPipe: readBoolean(options.spaceAfterPipe, 'spaceAfterPipe', false),
        spaceBeforeSeparator: readSpaceCount(
            options.spaceBeforeSeparator,
            'spaceBeforeSeparator',
            defaultSpace,
        ),
        spaceAfterSeparator: readSpaceCount(
            options.spaceAfterSeparator,
            'spaceAfterSeparator',
            defaultSpace,
        ),
        trailingSpaceOnEmptyValue: readBoolean(
            options.trailingSpaceOnEmptyValue,
            'trailingSpaceOnEmptyValue',
            false,
        ),
        closingNewline: readBoolean(options.closingNewline, 'closingNewline', true),
    };
};

const normalizeTemplateTitle = (root: Token, rawName: string): string => {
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

const matchesAnyMatcher = (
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
    return regexes.some((re) => candidates.some((candidate) => re.test(candidate)));
};

const measureKeyWidth = (keyTrimmed: string, mode: TemplateKeyWidthMode): number =>
    mode === 'code-point' ? countCodePoints(keyTrimmed) : getEastAsianDisplayWidth(keyTrimmed);

const trimAsciiWsAndNl = (text: string): string =>
    text.replace(LEADING_WS_OR_NL, '').replace(TRAILING_WS_OR_NL, '');

/**
 * 在匿名参数值容器的顶层文本节点中查找最早出现的合法自定义分隔符。
 *
 * 仅扫描顶层 `text` 子节点（不进入链接、模板、注释、扩展标签内部），
 * 同一最小偏移处优先选择更长的分隔符，并要求分隔符左侧修剪空白后非空且不含换行。
 */
const findCustomSeparator = (
    param: ParamToken,
    customSeparators: readonly string[],
    widthMode: TemplateKeyWidthMode,
): AnalyzedParam => {
    if (customSeparators.length === 0) {
        return { kind: 'anonymous', param };
    }

    const valContainer = param.lastChild;
    let prefixRaw = '';

    for (const child of valContainer.childNodes) {
        if (child.type !== 'text') {
            prefixRaw += child.toString();
            if (prefixRaw.replace(LEADING_WS_OR_NL, '').includes('\n')) {
                return { kind: 'anonymous', param };
            }
            continue;
        }

        let bestOffset = -1;
        let bestSep = '';
        for (const sep of customSeparators) {
            const idx = child.data.indexOf(sep);
            if (idx === -1) {
                continue;
            }
            if (
                bestOffset === -1 ||
                idx < bestOffset ||
                (idx === bestOffset && sep.length > bestSep.length)
            ) {
                bestOffset = idx;
                bestSep = sep;
            }
        }

        if (bestOffset !== -1) {
            const keyRaw = prefixRaw + child.data.slice(0, bestOffset);
            const keyTrimmed = trimAsciiWsAndNl(keyRaw);
            if (keyTrimmed.length === 0 || keyTrimmed.includes('\n')) {
                return { kind: 'anonymous', param };
            }
            return {
                kind: 'custom',
                param,
                sep: bestSep,
                sepNode: child,
                sepOffset: bestOffset,
                keyWidth: measureKeyWidth(keyTrimmed, widthMode),
            };
        }

        prefixRaw += child.data;
        if (prefixRaw.replace(LEADING_WS_OR_NL, '').includes('\n')) {
            return { kind: 'anonymous', param };
        }
    }

    return { kind: 'anonymous', param };
};

const analyzeParam = (
    param: ParamToken,
    customSeparators: readonly string[],
    widthMode: TemplateKeyWidthMode,
): AnalyzedParam => {
    if (!param.anon) {
        const keyTrimmed = trimAsciiWsAndNl(param.firstChild.toString());
        if (keyTrimmed.includes('\n')) {
            return { kind: 'multiline-key' };
        }
        return {
            kind: 'ast-equal',
            param,
            keyWidth: measureKeyWidth(keyTrimmed, widthMode),
        };
    }

    return findCustomSeparator(param, customSeparators, widthMode);
};

const isWhitespaceOnlyContainer = (container: Token): boolean =>
    container.childNodes.every(
        (child) => child.type === 'text' && ALL_ASCII_WS_OR_NL.test(child.data),
    );

const replaceWhitespaceOnlyContainer = (container: Token, nextText: string): boolean => {
    if (container.toString() === nextText) {
        return false;
    }
    const { childNodes } = container;
    if (childNodes.length === 0) {
        container.append(nextText);
        return true;
    }
    const [first] = childNodes;
    if (first?.type === 'text') {
        for (let i = childNodes.length - 1; i >= 1; i--) {
            childNodes[i]?.remove();
        }
        first.replaceData(nextText);
        return true;
    }
    for (let i = childNodes.length - 1; i >= 0; i--) {
        childNodes[i]?.remove();
    }
    if (nextText.length > 0) {
        container.append(nextText);
    }
    return true;
};

/** 规范化容器开头所有 `[ \t\n]` 为 `want`，不影响首个非文本节点之后的内容。 */
const setContainerLeadingWhitespace = (container: Token, want: string): boolean => {
    let changed = false;
    while (container.childNodes.length >= 2) {
        const [first, second] = container.childNodes;
        if (
            first?.type === 'text' &&
            second?.type === 'text' &&
            ALL_ASCII_WS_OR_NL.test(first.data)
        ) {
            first.remove();
            changed = true;
        } else {
            break;
        }
    }

    const first = container.firstChild;
    if (first === undefined) {
        if (want.length > 0) {
            container.append(want);
            return true;
        }
        return changed;
    }
    if (first.type === 'text') {
        const next = want + first.data.replace(LEADING_WS_OR_NL, '');
        if (next !== first.data) {
            first.replaceData(next);
            return true;
        }
        return changed;
    }
    if (want.length > 0) {
        container.insertAt(want, 0);
        return true;
    }
    return changed;
};

/** 规范化容器末尾所有 `[ \t\n]` 为 `want`，保留末尾注释等非文本节点本体。 */
const setContainerTrailingWhitespace = (container: Token, want: string): boolean => {
    let changed = false;
    while (container.childNodes.length >= 2) {
        const last = container.childNodes.at(-1);
        const prev = container.childNodes.at(-2);
        if (last?.type === 'text' && prev?.type === 'text' && ALL_ASCII_WS_OR_NL.test(last.data)) {
            last.remove();
            changed = true;
        } else {
            break;
        }
    }

    const last = container.lastChild;
    if (last === undefined) {
        if (want.length > 0) {
            container.append(want);
            return true;
        }
        return changed;
    }
    if (last.type === 'text') {
        const next = last.data.replace(TRAILING_WS_OR_NL, '') + want;
        if (next !== last.data) {
            last.replaceData(next);
            return true;
        }
        return changed;
    }
    if (want.length > 0) {
        container.append(want);
        return true;
    }
    return changed;
};

/**
 * 规范化非空参数值开头的水平空白：
 * - 若值在剥离前导水平空白后以 `\n` 开头，仅去除 `\n` 前的水平空白并保留该 `\n`，
 *   避免折叠行首块级语法（如 `*`、`#`、`{|`、`==`）；
 * - 否则将前导水平空白统一替换为 `spaceAfterSep`。
 */
const setValueLeadingWhitespace = (container: Token, spaceAfterSep: string): boolean => {
    let changed = false;
    while (container.childNodes.length >= 2) {
        const [first, second] = container.childNodes;
        if (
            first?.type === 'text' &&
            second?.type === 'text' &&
            HORIZONTAL_WS_ONLY.test(first.data)
        ) {
            first.remove();
            changed = true;
        } else {
            break;
        }
    }

    const first = container.firstChild;
    if (first === undefined) {
        return changed;
    }
    if (first.type === 'text') {
        const afterHws = first.data.replace(LEADING_HORIZONTAL_WS, '');
        const next = afterHws.startsWith('\n') ? afterHws : spaceAfterSep + afterHws;
        if (next !== first.data) {
            first.replaceData(next);
            return true;
        }
        return changed;
    }
    if (spaceAfterSep.length > 0) {
        container.insertAt(spaceAfterSep, 0);
        return true;
    }
    return changed;
};

const formatAstEqualParam = (
    param: ParamToken,
    keyWidth: number,
    maxKeyWidth: number,
    expectedTail: string,
    opts: ResolvedOptions,
): boolean => {
    let changed = false;
    const keyContainer = param.firstChild;
    const valContainer = param.lastChild;
    const leadingPipeSpace = opts.spaceAfterPipe ? ' ' : '';
    const beforeCount =
        opts.style === 'aligned'
            ? maxKeyWidth - keyWidth + opts.spaceBeforeSeparator
            : opts.spaceBeforeSeparator;
    const beforeSpaces = ' '.repeat(beforeCount);
    const afterSpaces = ' '.repeat(opts.spaceAfterSeparator);

    if (isWhitespaceOnlyContainer(keyContainer)) {
        const expectedKey = leadingPipeSpace + beforeSpaces;
        if (replaceWhitespaceOnlyContainer(keyContainer, expectedKey)) {
            changed = true;
        }
    } else {
        if (setContainerLeadingWhitespace(keyContainer, leadingPipeSpace)) {
            changed = true;
        }
        if (setContainerTrailingWhitespace(keyContainer, beforeSpaces)) {
            changed = true;
        }
    }

    if (isWhitespaceOnlyContainer(valContainer)) {
        const expectedVal = (opts.trailingSpaceOnEmptyValue ? afterSpaces : '') + expectedTail;
        if (replaceWhitespaceOnlyContainer(valContainer, expectedVal)) {
            changed = true;
        }
    } else {
        if (setValueLeadingWhitespace(valContainer, afterSpaces)) {
            changed = true;
        }
        if (setContainerTrailingWhitespace(valContainer, expectedTail)) {
            changed = true;
        }
    }

    return changed;
};

const formatCustomParam = (
    param: ParamToken,
    sep: string,
    sepNode: AstText,
    sepOffset: number,
    keyWidth: number,
    maxKeyWidth: number,
    expectedTail: string,
    opts: ResolvedOptions,
): boolean => {
    let changed = false;
    const valContainer = param.lastChild;
    const leadingPipeSpace = opts.spaceAfterPipe ? ' ' : '';
    const beforeCount =
        opts.style === 'aligned'
            ? maxKeyWidth - keyWidth + opts.spaceBeforeSeparator
            : opts.spaceBeforeSeparator;
    const beforeSpaces = ' '.repeat(beforeCount);
    const afterSpaces = ' '.repeat(opts.spaceAfterSeparator);

    const sepIndex = valContainer.childNodes.indexOf(sepNode);
    if (sepIndex === -1) {
        return false;
    }

    const leftText = sepNode.data.slice(0, sepOffset);
    const rightText = sepNode.data.slice(sepOffset + sep.length);

    let nextLeft: string;
    if (sepIndex === 0) {
        nextLeft = leadingPipeSpace + trimAsciiWsAndNl(leftText) + beforeSpaces;
    } else {
        if (setContainerLeadingWhitespace(valContainer, leadingPipeSpace)) {
            changed = true;
        }
        nextLeft = leftText.replace(TRAILING_WS_OR_NL, '') + beforeSpaces;
    }

    // 规范化开头可能移除了前面的冗余空白节点，重新获取 sepNode 当前下标。
    const currentSepIndex = valContainer.childNodes.indexOf(sepNode);
    const trailingSiblings = valContainer.childNodes.slice(currentSepIndex + 1);
    const rightIsEmpty =
        ALL_ASCII_WS_OR_NL.test(rightText) &&
        trailingSiblings.every(
            (child) => child.type === 'text' && ALL_ASCII_WS_OR_NL.test(child.data),
        );

    let nextRight: string;
    if (rightIsEmpty) {
        for (let i = trailingSiblings.length - 1; i >= 0; i--) {
            trailingSiblings[i]?.remove();
            changed = true;
        }
        nextRight = (opts.trailingSpaceOnEmptyValue ? afterSpaces : '') + expectedTail;
    } else if (trailingSiblings.length === 0) {
        const afterHws = rightText.replace(LEADING_HORIZONTAL_WS, '');
        const startNorm = afterHws.startsWith('\n') ? afterHws : afterSpaces + afterHws;
        nextRight = startNorm.replace(TRAILING_WS_OR_NL, '') + expectedTail;
    } else {
        const afterHws = rightText.replace(LEADING_HORIZONTAL_WS, '');
        if (afterHws.startsWith('\n')) {
            nextRight = afterHws;
        } else if (afterHws.length > 0) {
            nextRight = afterSpaces + afterHws;
        } else {
            const [nextSib] = trailingSiblings;
            if (nextSib?.type === 'text' && /^[ \t]*\n/u.test(nextSib.data)) {
                const stripped = nextSib.data.replace(LEADING_HORIZONTAL_WS, '');
                if (stripped !== nextSib.data) {
                    nextSib.replaceData(stripped);
                    changed = true;
                }
                nextRight = '';
            } else {
                nextRight = afterSpaces;
            }
        }
    }

    const nextSepData = nextLeft + sep + nextRight;
    if (nextSepData !== sepNode.data) {
        sepNode.replaceData(nextSepData);
        changed = true;
    }

    if (!rightIsEmpty && trailingSiblings.length > 0) {
        if (setContainerTrailingWhitespace(valContainer, expectedTail)) {
            changed = true;
        }
    }

    return changed;
};

/**
 * 规范化普通匿名参数末尾换行与下一行缩进：
 * 不改写参数本体文本与前导空白，仅替换末尾 `\n[ \t]*$`（或按需追加）。
 */
const formatAnonymousParam = (param: ParamToken, expectedTail: string): boolean => {
    const valContainer = param.lastChild;
    const last = valContainer.lastChild;
    if (last === undefined) {
        if (expectedTail.length > 0) {
            valContainer.append(expectedTail);
            return true;
        }
        return false;
    }
    if (last.type === 'text') {
        const match = TRAILING_NL_AND_INDENT.exec(last.data);
        if (match !== null) {
            const next = last.data.slice(0, match.index) + expectedTail;
            if (next !== last.data) {
                last.replaceData(next);
                return true;
            }
            return false;
        }
        if (expectedTail.length > 0) {
            last.replaceData(last.data + expectedTail);
            return true;
        }
        return false;
    }
    if (expectedTail.length > 0) {
        valContainer.append(expectedTail);
        return true;
    }
    return false;
};

/**
 * 对达到参数数量阈值的普通模板执行多行换行与参数分隔符排版。
 *
 * **安全边界（`unsafe`）**：
 * - 默认关闭（`defaultEnabled: false`），需在配置中显式开启；
 * - 仅处理普通模板（排除 `{{#invoke:...}}` 与解析器函数/魔术字），并递归排版允许上下文中的嵌套模板；
 * - 原生 `=` 命名参数始终生效；可选通过 `customSeparators` / `templateCustomSeparators` 额外识别如 `::` 等自定义分隔符，
 *   并在同一模板内与 `=` 参数统一对齐；
 * - 默认（`allowAnonymous: false`）跳过含普通匿名参数的模板；开启 `allowAnonymous` 或配置自定义分隔符时，
 *   会改写 MediaWiki 底层视为匿名参数的周边空白与换行，因此规则标记为 `unsafe`；
 * - 自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释、
 *   逐行解析扩展标签（`<gallery>`、`<imagemap>`、`<charinsert>`、`<inputbox>`）及单行/属性/键名元容器；
 * - 保留以换行起始的参数值前导换行，避免破坏行首块级语法；含多行键名的模板保守跳过。
 */
export const templateLayout = defineRule<TemplateLayoutOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'unsafe',
        phase: 'ast-format',
        order: 0,
        defaultEnabled: false,
    },
    run({ root, options }): boolean {
        const opts = readOptions(options);
        const includeStrings = new Set(
            opts.includeStrings.map((name) => normalizeTemplateTitle(root, name)),
        );
        const excludeStrings = new Set(
            opts.excludeStrings.map((name) => normalizeTemplateTitle(root, name)),
        );
        const templateCustomSepMap = new Map<string, readonly string[]>();
        for (const [name, seps] of opts.templateCustomSeparators) {
            templateCustomSepMap.set(normalizeTemplateTitle(root, name), seps);
        }
        const hasIncludeFilter = includeStrings.size > 0 || opts.includeRegexes.length > 0;
        const hasExcludeFilter = excludeStrings.size > 0 || opts.excludeRegexes.length > 0;

        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root) {
                if (isProtectedContentNode(token)) {
                    return false;
                }
                if (token.is('ext') && LINE_BASED_EXT_TAGS.has((token.name ?? '').toLowerCase())) {
                    return false;
                }
                if (SINGLE_LINE_CONTAINER_TYPES.has(token.type)) {
                    return false;
                }
            }

            if (!token.is('template')) {
                return true;
            }

            const args = token.getAllArgs();
            if (args.length < opts.minParams) {
                return true;
            }

            const templateName = token.name;
            if (
                hasIncludeFilter &&
                !matchesAnyMatcher(root, templateName, includeStrings, opts.includeRegexes)
            ) {
                return true;
            }
            if (
                hasExcludeFilter &&
                matchesAnyMatcher(root, templateName, excludeStrings, opts.excludeRegexes)
            ) {
                return true;
            }

            const effectiveCustomSeps =
                templateCustomSepMap.get(templateName) ?? opts.customSeparators;

            const analyzed: AnalyzedParam[] = [];
            let maxKeyWidth = 0;

            for (const param of args) {
                const item = analyzeParam(param, effectiveCustomSeps, opts.keyWidthMode);
                if (item.kind === 'multiline-key') {
                    return true;
                }
                if (item.kind === 'anonymous' && !opts.allowAnonymous) {
                    return true;
                }
                if (item.kind === 'ast-equal' || item.kind === 'custom') {
                    if (item.keyWidth > maxKeyWidth) {
                        maxKeyWidth = item.keyWidth;
                    }
                }
                analyzed.push(item);
            }

            const nameTail = `\n${opts.pipeIndent}`;
            if (setContainerTrailingWhitespace(token.firstChild, nameTail)) {
                changed = true;
            }

            for (let i = 0; i < analyzed.length; i++) {
                const item = analyzed[i];
                if (item === undefined) {
                    continue;
                }
                const isLast = i === analyzed.length - 1;
                const expectedTail = isLast
                    ? opts.closingNewline
                        ? '\n'
                        : ''
                    : `\n${opts.pipeIndent}`;

                if (item.kind === 'ast-equal') {
                    if (
                        formatAstEqualParam(
                            item.param,
                            item.keyWidth,
                            maxKeyWidth,
                            expectedTail,
                            opts,
                        )
                    ) {
                        changed = true;
                    }
                } else if (item.kind === 'custom') {
                    if (
                        formatCustomParam(
                            item.param,
                            item.sep,
                            item.sepNode,
                            item.sepOffset,
                            item.keyWidth,
                            maxKeyWidth,
                            expectedTail,
                            opts,
                        )
                    ) {
                        changed = true;
                    }
                } else if (item.kind === 'anonymous') {
                    if (formatAnonymousParam(item.param, expectedTail)) {
                        changed = true;
                    }
                }
            }

            return true;
        });

        return changed;
    },
});
