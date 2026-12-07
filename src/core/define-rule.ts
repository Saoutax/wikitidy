import type { Rule } from './types.js';

/**
 * 附带选项类型标记的规则定义，用于在编译期保留单条规则的 `id` 与选项类型，
 * 运行时仍完全等价于普通 `Rule`。
 */
export type DefinedRule<
    TRule extends Rule = Rule,
    TOptions extends object = Record<string, never>,
> = TRule & {
    /** 仅用于 TypeScript 类型推导的幻影属性，运行时不存在。 */
    readonly __options: TOptions;
};

/** 提取规则实例的字面量 ID 类型。 */
export type RuleIdOf<TRule extends Rule> = TRule['meta']['id'];

/** 提取规则实例声明的选项类型；未通过 `defineRule` 指定时回退为空对象映射。 */
export type RuleOptionsOf<TRule> = TRule extends { readonly __options: infer TOptions }
    ? TOptions
    : Record<string, never>;

/**
 * `defineRule` 的重载函数签名接口：
 * - 无选项规则可直接传入规则对象：`defineRule({ meta, ... })`
 * - 带选项规则可通过柯里化传入选项类型：`defineRule<MyOptions>()({ meta, ... })`
 */
interface DefineRuleFn {
    <const TRule extends Rule>(rule: TRule): DefinedRule<TRule, Record<string, never>>;
    <TOptions extends object>(): <const TRule extends Rule>(
        rule: TRule,
    ) => DefinedRule<TRule, TOptions>;
}

/**
 * 定义规则的轻量工厂函数。
 *
 * 用于统一约束规则结构并精确保留 `meta.id` 字面量与规则选项类型，
 * 供 `src/rules/index.ts` 自动汇总 `RuleOptionsMap`。
 */
export const defineRule: DefineRuleFn = (<const TRule extends Rule>(
    rule?: TRule,
): DefinedRule<TRule> | ((inner: TRule) => DefinedRule<TRule>) => {
    if (rule !== undefined) {
        return rule as DefinedRule<TRule>;
    }
    return (inner: TRule): DefinedRule<TRule> => inner as DefinedRule<TRule>;
}) as DefineRuleFn;
