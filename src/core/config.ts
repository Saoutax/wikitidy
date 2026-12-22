import { rules as defaultRules, type RuleOptionsMap } from '../rules/index.js';
import { isPlainObject } from '../utils/options.js';
import type {
    EnabledRule,
    Rule,
    RuleCategory,
    RuleOptions,
    RulePhase,
    RuleSwitch,
    TidyOptions,
} from './types.js';

/** 零配置默认策略：仅启用纯格式化（`style`）分类。 */
export const DEFAULT_CATEGORIES: Readonly<Record<RuleCategory, RuleSwitch>> = {
    style: 'on',
    lint: 'off',
    hygiene: 'off',
};

const PHASE_ORDER: Readonly<Record<RulePhase, number>> = {
    'lint-fix': 0,
    'ast-fix': 1,
    'ast-format': 2,
};

const DEFAULT_RULE_IDS: ReadonlySet<string> = new Set(defaultRules.map(rule => rule.meta.id));

/** 按阶段优先级优先、同阶段权重次之、规则 ID 字典序最后的顺序比较两条已启用规则。 */
const compareRules = (a: EnabledRule, b: EnabledRule): number => {
    const byPhase = PHASE_ORDER[a.rule.meta.phase] - PHASE_ORDER[b.rule.meta.phase];
    if (byPhase !== 0) {
        return byPhase;
    }
    const byOrder = (a.rule.meta.order ?? 0) - (b.rule.meta.order ?? 0);
    if (byOrder !== 0) {
        return byOrder;
    }
    if (a.rule.meta.id === b.rule.meta.id) {
        return 0;
    }
    return a.rule.meta.id < b.rule.meta.id ? -1 : 1;
};

const readCategorySwitch = (category: RuleCategory, value: unknown): RuleSwitch => {
    if (value === undefined) {
        return DEFAULT_CATEGORIES[category];
    }
    if (value === 'on' || value === 'off') {
        return value;
    }
    throw new RangeError(`Invalid category switch for "${category}": ${JSON.stringify(value)}`);
};

/**
 * 将用户传入的 `options` 解析为按执行顺序排列的已启用规则列表。
 *
 * 默认情况下，当规则所属分类为 `"on"`、满足 `allowUnsafe` 约束且自身声明 `defaultEnabled` 时启用。
 * 在 `rules` 中显式指定 `"on"`（或 `["on", options]`）可无视上述条件强制启用；
 * 指定 `"off"` 则始终禁用该规则。
 *
 * @throws `RangeError` 当 `options` 包含未知规则 ID、非法分类/规则开关或非法 `allowUnsafe` 值时抛出。
 */
export const resolveRules = <TRules extends Record<string, object> = RuleOptionsMap>(
    options: TidyOptions<TRules> = {},
    registry: readonly Rule[] = defaultRules,
): EnabledRule[] => {
    const categoriesInput: unknown = options.categories;
    if (categoriesInput !== undefined) {
        if (!isPlainObject(categoriesInput)) {
            throw new RangeError(`Invalid "categories" option: ${JSON.stringify(categoriesInput)}`);
        }
        const unknownCategoryKeys = Object.keys(categoriesInput).filter(
            key => key !== 'style' && key !== 'lint' && key !== 'hygiene',
        );
        if (unknownCategoryKeys.length > 0) {
            throw new RangeError(`Unknown categories: ${unknownCategoryKeys.join(', ')}`);
        }
    }
    const categories: Record<RuleCategory, RuleSwitch> = {
        style: readCategorySwitch('style', categoriesInput?.style),
        lint: readCategorySwitch('lint', categoriesInput?.lint),
        hygiene: readCategorySwitch('hygiene', categoriesInput?.hygiene),
    };
    const allowUnsafeValue: unknown = options.allowUnsafe;
    if (allowUnsafeValue !== undefined && typeof allowUnsafeValue !== 'boolean') {
        throw new RangeError(`Invalid "allowUnsafe" option: ${JSON.stringify(allowUnsafeValue)}`);
    }
    const allowUnsafe = allowUnsafeValue ?? false;
    const rulesInput: unknown = options.rules;
    if (rulesInput !== undefined && !isPlainObject(rulesInput)) {
        throw new RangeError(`Invalid "rules" option: ${JSON.stringify(rulesInput)}`);
    }
    const overrides: Readonly<Record<string, unknown>> = rulesInput ?? {};

    const overrideKeys = Object.keys(overrides);
    const hasOverrides = overrideKeys.length > 0;
    if (hasOverrides) {
        const knownIds =
            registry === defaultRules
                ? DEFAULT_RULE_IDS
                : new Set(registry.map(rule => rule.meta.id));
        for (const id of overrideKeys) {
            if (!knownIds.has(id)) {
                throw new RangeError(`Unknown rule: ${id}`);
            }
        }
    }

    const enabled: EnabledRule[] = [];
    for (const rule of registry) {
        const { category, safety, defaultEnabled, id } = rule.meta;
        let isEnabled =
            categories[category] === 'on' && (safety === 'safe' || allowUnsafe) && defaultEnabled;
        let ruleOptions: RuleOptions = {};

        if (hasOverrides) {
            const override = Object.hasOwn(overrides, id) ? overrides[id] : undefined;
            if (override === 'on') {
                isEnabled = true;
            } else if (override === 'off') {
                isEnabled = false;
            } else if (Array.isArray(override)) {
                if (override.length > 2 || override[0] !== 'on') {
                    throw new RangeError(
                        `Invalid rule config for "${id}": array form must be ["on"] or ["on", options].`,
                    );
                }
                const rawOptions: unknown = override[1];
                if (rawOptions !== undefined && !isPlainObject(rawOptions)) {
                    throw new RangeError(`Invalid rule options for "${id}": expected an object.`);
                }
                isEnabled = true;
                // 浅拷贝，避免外部修改 options 影响后续调用。
                ruleOptions = rawOptions === undefined ? {} : { ...rawOptions };
            } else if (override !== undefined) {
                throw new RangeError(
                    `Invalid rule config for "${id}": ${JSON.stringify(override)}`,
                );
            }
        }

        if (isEnabled) {
            const parsedOptions =
                rule.parseOptions === undefined ? undefined : rule.parseOptions(ruleOptions);
            enabled.push({ rule, options: ruleOptions, parsedOptions });
        }
    }

    return enabled.sort(compareRules);
};
