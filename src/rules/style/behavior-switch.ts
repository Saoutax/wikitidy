import Parser, { type Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';

const RULE_ID = 'style/behavior-switch';

/** 纯 ASCII 半角状态开关关键词（不含外层下划线定界符）。 */
const ASCII_SWITCH_WORD = /^[A-Za-z0-9_]+$/u;

/**
 * 在 MediaWiki 渲染中按原始字面值传递、比较或排序的容器节点类型：
 * - `template` / `magic-word` / `arg`：模板参数名、参数值、解析器函数与模块入参可能依赖原始字面文本；
 * - `category`：分类排序键按字面字符串排序；
 * - `converter`：手工字词转换规则内部字面内容不应改写。
 */
const SKIPPED_CONTAINER_TYPES: ReadonlySet<string> = new Set([
    'template',
    'magic-word',
    'arg',
    'category',
    'converter',
]);

interface TargetLookup {
    readonly insensitiveTargets: ReadonlyMap<string, string>;
    readonly sensitiveTargets: ReadonlyMap<string, string>;
    readonly insensitiveAliases: Readonly<Record<string, string>>;
    readonly sensitiveAliases: Readonly<Record<string, string>>;
}

/** 按长度降序、再按字典序升序，单遍选出候选列表中的最佳别名，保证多英文别名时选择结果确定且优先完整写法。 */
const pickBestAlias = (aliases: readonly string[]): string | undefined => {
    let best: string | undefined;
    for (const alias of aliases) {
        if (
            best === undefined ||
            alias.length > best.length ||
            (alias.length === best.length && alias < best)
        ) {
            best = alias;
        }
    }
    return best;
};

/** 从别名映射表中按规范名（小写）分组收集全部纯 ASCII 半角别名。 */
const groupAsciiAliases = (aliasMap: Readonly<Record<string, string>>): Map<string, string[]> => {
    const grouped = new Map<string, string[]>();
    for (const [alias, rawCanonical] of Object.entries(aliasMap)) {
        if (!ASCII_SWITCH_WORD.test(alias)) {
            continue;
        }
        const canonical = rawCanonical.toLowerCase();
        const list = grouped.get(canonical);
        if (list === undefined) {
            grouped.set(canonical, [alias]);
        } else {
            list.push(alias);
        }
    }
    return grouped;
};

/** 为大小写不敏感状态开关选定唯一的半角英文全大写写法。 */
const pickInsensitiveTarget = (
    canonical: string,
    aliases: readonly string[],
): string | undefined => {
    if (aliases.length === 0) {
        return undefined;
    }
    const exact = aliases.find(alias => alias.toLowerCase() === canonical);
    if (exact !== undefined) {
        return `__${exact.toUpperCase()}__`;
    }
    const chosen = pickBestAlias(aliases);
    return chosen === undefined ? undefined : `__${chosen.toUpperCase()}__`;
};

/**
 * 为大小写敏感状态开关选定唯一的半角英文写法。
 *
 * 严格保留别名在站点配置中的原始大小写（标准 MediaWiki 均为全大写，如 `HIDDENCAT`、`DISAMBIG`、
 * `EXPECTED_UNCONNECTED_PAGE`），避免把自定义大小写敏感开关错误转大写导致失效。
 */
const pickSensitiveTarget = (canonical: string, aliases: readonly string[]): string | undefined => {
    if (aliases.length === 0) {
        return undefined;
    }
    const exactMatches = aliases.filter(alias => alias.toLowerCase() === canonical);
    if (exactMatches.length > 0) {
        const upperExact = exactMatches.find(alias => alias === alias.toUpperCase());
        const chosen = upperExact ?? pickBestAlias(exactMatches);
        return chosen === undefined ? undefined : `__${chosen}__`;
    }

    const upperAliases = aliases.filter(alias => alias === alias.toUpperCase());
    const candidates = upperAliases.length > 0 ? upperAliases : aliases;
    const chosen = pickBestAlias(candidates);
    return chosen === undefined ? undefined : `__${chosen}__`;
};

/** 依据当前站点配置构建状态开关规范目标写法查表结构。 */
const buildTargetLookup = (config: Config): TargetLookup => {
    const [, , insensitiveAliases, sensitiveAliases] = config.doubleUnderscore;
    const insensitiveTargets = new Map<string, string>();
    const sensitiveTargets = new Map<string, string>();

    for (const [canonical, aliases] of groupAsciiAliases(insensitiveAliases)) {
        const target = pickInsensitiveTarget(canonical, aliases);
        if (target !== undefined) {
            insensitiveTargets.set(canonical, target);
        }
    }

    for (const [canonical, aliases] of groupAsciiAliases(sensitiveAliases)) {
        const target = pickSensitiveTarget(canonical, aliases);
        if (target !== undefined) {
            sensitiveTargets.set(canonical, target);
        }
    }

    return {
        insensitiveTargets,
        sensitiveTargets,
        insensitiveAliases,
        sensitiveAliases,
    };
};

const readAliasCanonical = (
    aliases: Readonly<Record<string, string>>,
    key: string,
): string | undefined => (Object.hasOwn(aliases, key) ? aliases[key] : undefined);

const resolveFromGroup = (
    raw: string,
    innerText: string,
    canonical: string,
    targets: ReadonlyMap<string, string>,
    aliases: Readonly<Record<string, string>>,
    innerKey: string,
): string | undefined => {
    const target = targets.get(canonical);
    if (target !== undefined) {
        return target;
    }
    if (
        raw.startsWith('＿＿') &&
        readAliasCanonical(aliases, innerKey)?.toLowerCase() === canonical
    ) {
        return `__${innerText}__`;
    }
    return undefined;
};

/**
 * 解析单个状态开关节点的目标规范写法：
 * - 优先映射到站点配置中的标准英文半角写法（不敏感开关统一全大写，敏感开关保留配置精确大小写）；
 * - 若站点配置中该开关不存在任何 ASCII 英文别名且原文采用全角下划线，
 *   仅当配置存在等价半角写法时将其转为半角，否则返回 `undefined` 保持原样。
 */
const resolveTargetSwitch = (
    raw: string,
    innerText: string,
    canonical: string,
    lookup: TargetLookup,
): string | undefined => {
    const { insensitiveTargets, sensitiveTargets, insensitiveAliases, sensitiveAliases } = lookup;
    const canonicalKey = canonical.toLowerCase();
    const innerLower = innerText.toLowerCase();
    const rawLower = raw.toLowerCase();

    if (
        readAliasCanonical(sensitiveAliases, innerText)?.toLowerCase() === canonicalKey ||
        readAliasCanonical(sensitiveAliases, raw)?.toLowerCase() === canonicalKey
    ) {
        return resolveFromGroup(
            raw,
            innerText,
            canonicalKey,
            sensitiveTargets,
            sensitiveAliases,
            innerText,
        );
    }

    if (
        readAliasCanonical(insensitiveAliases, innerLower)?.toLowerCase() === canonicalKey ||
        readAliasCanonical(insensitiveAliases, rawLower)?.toLowerCase() === canonicalKey
    ) {
        return resolveFromGroup(
            raw,
            innerText,
            canonicalKey,
            insensitiveTargets,
            insensitiveAliases,
            innerLower,
        );
    }

    return insensitiveTargets.get(canonicalKey) ?? sensitiveTargets.get(canonicalKey);
};

/** 收集紧邻节点左侧连续文本节点的末行内容（不含换行符）。 */
const getPrecedingTextLine = (token: Token): string => {
    let line = '';
    for (
        let sibling = token.previousSibling;
        sibling?.type === 'text';
        sibling = sibling.previousSibling
    ) {
        const { data } = sibling;
        const nlIndex = data.lastIndexOf('\n');
        if (nlIndex !== -1) {
            return data.slice(nlIndex + 1) + line;
        }
        line = data + line;
    }
    return line;
};

/**
 * 校验将全角下划线状态开关（`＿＿...＿＿`）转为半角（`__...__`）时，
 * 新引入的前导 `__` 是否会被左侧紧邻文本抢先拼成其他状态开关（如 `__notoc＿＿目次＿＿` -> `__notoc__TOC__`）。
 */
const hasFullWidthPrefixCollision = (
    token: Token,
    canonical: string,
    target: string,
    config: Config,
): boolean => {
    const prevLine = getPrecedingTextLine(token);
    if (!prevLine.includes('__')) {
        return false;
    }
    const probe = Parser.parse(`${prevLine}${target}`, false, 'double-underscore', config);
    const [first, second] = probe.childNodes;
    return !(
        probe.childNodes.length === 2 &&
        first?.type === 'text' &&
        first.data === prevLine &&
        second !== undefined &&
        second.type !== 'text' &&
        second.is('double-underscore') &&
        second.name === canonical &&
        second.toString() === target
    );
};

/**
 * 规范化 MediaWiki 状态开关（Behavior switches）的书写形式为半角双下划线与标准英文全大写。
 *
 * **安全边界（`safe`）**：
 * - 默认关闭（`defaultEnabled: false`），作为偏主观的写法规范须在 `rules` 中显式开启；
 * - 严格站点无关：依据本次整理使用的站点配置动态映射目标英文写法，
 *   不硬编码特定站点的魔术字表；对大小写不敏感开关统一全大写（如 `__notoc__`、`__无目录__` -> `__NOTOC__`，
 *   `__nocc__` -> `__NOCONTENTCONVERT__`），对大小写敏感开关保留配置规定的精确大小写（如 `__消除歧义__` -> `__DISAMBIG__`）；
 * - 若自定义站点存在无英文别名的私有全角状态开关，仅在站点配置存在等价半角写法时转为半角，否则保持原样；
 * - 全角转半角前校验紧邻前驱文本边界，避免如 `__notoc＿＿目次＿＿` 转为 `__notoc__TOC__` 后被左侧抢先匹配；
 * - 替换前通过重解析校验目标节点与原节点指向同一规范状态开关；
 * - 自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释，
 *   以及模板调用、解析器函数、模板参数、分类排序键与字词转换规则内部。
 */
export const behaviorSwitch = defineRule({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        defaultEnabled: false,
    },
    run({ root, getParserConfig }): boolean {
        let lookup: TargetLookup | undefined;
        let changed = false;

        walkTokens(root, token => {
            if (
                token !== root &&
                (isProtectedContentNode(token) || SKIPPED_CONTAINER_TYPES.has(token.type))
            ) {
                return false;
            }
            if (!token.is('double-underscore')) {
                return true;
            }
            if (token === root) {
                return false;
            }

            const config = getParserConfig();
            if (config === undefined) {
                return false;
            }
            lookup ??= buildTargetLookup(config);
            const raw = token.toString();
            const target = resolveTargetSwitch(raw, token.innerText, token.name, lookup);
            if (target === undefined || target === raw) {
                return false;
            }

            if (
                raw.startsWith('＿＿') &&
                target.startsWith('__') &&
                hasFullWidthPrefixCollision(token, token.name, target, config)
            ) {
                return false;
            }

            const parsed = Parser.parse(target, false, 'double-underscore', config);
            const replacement = parsed.firstChild;
            if (
                parsed.childNodes.length !== 1 ||
                replacement === undefined ||
                replacement.type === 'text' ||
                !replacement.is('double-underscore') ||
                replacement.name !== token.name ||
                replacement.toString() !== target
            ) {
                return false;
            }

            token.safeReplaceWith(replacement);
            changed = true;
            return false;
        });

        return changed;
    },
});
