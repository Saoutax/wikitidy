import type {
    AstRule,
    AstRuleContext,
    LintFixContext,
    LintFixRule,
    Rule,
    RuleCategory,
    RuleMeta,
    RuleOptions,
    TextPatch,
} from './types.js';

/** 仅用于编译期携带规则选项类型的私有符号键，运行时不存在。 */
declare const RULE_OPTIONS: unique symbol;

/**
 * 附带选项类型标记的规则定义，用于在编译期保留单条规则的 `id` 与选项类型，
 * 运行时仍完全等价于普通 `Rule`。
 */
export type DefinedRule<TRule extends Rule = Rule, TOptions extends object = never> = TRule & {
    readonly [RULE_OPTIONS]: TOptions;
};

/** 提取规则实例的字面量 ID 类型。 */
export type RuleIdOf<TRule extends Rule> = TRule['meta']['id'];

/** 提取规则实例声明的选项类型；未通过 `defineRule<TOptions>()` 指定时为 `never`。 */
export type RuleOptionsOf<TRule> = TRule extends { readonly [RULE_OPTIONS]: infer TOptions }
    ? TOptions
    : never;

/**
 * 通过 `defineRule` 注册规则时的元数据强约束：
 * - `id` 须以 `<category>/` 开头，与 `category` 严格一致；
 * - `unsafe` 规则须声明 `defaultEnabled: false`。
 */
export type DefinedRuleMeta<
    TCategory extends RuleCategory = RuleCategory,
    TId extends `${TCategory}/${string}` = `${TCategory}/${string}`,
> = Omit<RuleMeta<TId>, 'category' | 'safety' | 'defaultEnabled'> & {
    readonly category: TCategory;
} & (
        | { readonly safety: 'safe'; readonly defaultEnabled: boolean }
        | { readonly safety: 'unsafe'; readonly defaultEnabled: false }
    );

type ParsedLintFixContext<TParsed> = Omit<LintFixContext, 'parsedOptions'> & {
    readonly parsedOptions: TParsed;
};

type ParsedAstRuleContext<TParsed> = Omit<AstRuleContext, 'parsedOptions'> & {
    readonly parsedOptions: TParsed;
};

interface PlainLintFixRuleDef<
    TCategory extends RuleCategory,
    TId extends `${TCategory}/${string}`,
> {
    readonly meta: DefinedRuleMeta<TCategory, TId> & { readonly phase: 'lint-fix' };
    readonly parseOptions?: undefined;
    fix(context: LintFixContext): TextPatch[];
}

interface ParsedLintFixRuleDef<
    TCategory extends RuleCategory,
    TId extends `${TCategory}/${string}`,
    TParsed,
> {
    readonly meta: DefinedRuleMeta<TCategory, TId> & { readonly phase: 'lint-fix' };
    parseOptions(options: RuleOptions): TParsed;
    fix(context: ParsedLintFixContext<TParsed>): TextPatch[];
}

interface PlainAstRuleDef<TCategory extends RuleCategory, TId extends `${TCategory}/${string}`> {
    readonly meta: DefinedRuleMeta<TCategory, TId> & {
        readonly phase: 'ast-fix' | 'ast-format';
    };
    readonly parseOptions?: undefined;
    run(context: AstRuleContext): boolean;
}

interface ParsedAstRuleDef<
    TCategory extends RuleCategory,
    TId extends `${TCategory}/${string}`,
    TParsed,
> {
    readonly meta: DefinedRuleMeta<TCategory, TId> & {
        readonly phase: 'ast-fix' | 'ast-format';
    };
    parseOptions(options: RuleOptions): TParsed;
    run(context: ParsedAstRuleContext<TParsed>): boolean;
}

interface DefineRuleWithOptions<TOptions extends object> {
    <TCategory extends RuleCategory, const TId extends `${TCategory}/${string}`>(
        rule: PlainLintFixRuleDef<TCategory, TId>,
    ): DefinedRule<LintFixRule<TId>, TOptions>;
    <TCategory extends RuleCategory, const TId extends `${TCategory}/${string}`, TParsed>(
        rule: ParsedLintFixRuleDef<TCategory, TId, TParsed>,
    ): DefinedRule<LintFixRule<TId>, TOptions>;
    <TCategory extends RuleCategory, const TId extends `${TCategory}/${string}`>(
        rule: PlainAstRuleDef<TCategory, TId>,
    ): DefinedRule<AstRule<TId>, TOptions>;
    <TCategory extends RuleCategory, const TId extends `${TCategory}/${string}`, TParsed>(
        rule: ParsedAstRuleDef<TCategory, TId, TParsed>,
    ): DefinedRule<AstRule<TId>, TOptions>;
}

/**
 * `defineRule` 的重载函数签名接口：
 * - 无选项规则可直接传入规则对象：`defineRule({ meta, ... })`
 * - 带选项规则可通过柯里化传入选项类型：`defineRule<MyOptions>()({ meta, ... })`
 */
interface DefineRuleFn extends DefineRuleWithOptions<never> {
    <TOptions extends object>(): DefineRuleWithOptions<TOptions>;
}

/**
 * 对声明了 `parseOptions` 的规则自动补齐 `parsedOptions` 回退解析：
 * - 经引擎执行时 `context.parsedOptions` 已预解析，零分配直接透传；
 * - 直接单测调用 `rule.run` / `rule.fix` 且未传 `parsedOptions` 时自动执行 `parseOptions(options)`。
 */
const wrapRule = (rule: Rule): DefinedRule => {
    if (rule.parseOptions === undefined) {
        return rule as DefinedRule;
    }
    if ('fix' in rule) {
        return {
            ...rule,
            fix(context: LintFixContext): TextPatch[] {
                if (context.parsedOptions !== undefined) {
                    return rule.fix(context);
                }
                return rule.fix({
                    ...context,
                    parsedOptions: rule.parseOptions?.(context.options),
                });
            },
        } as DefinedRule;
    }
    return {
        ...rule,
        run(context: AstRuleContext): boolean {
            if (context.parsedOptions !== undefined) {
                return rule.run(context);
            }
            return rule.run({
                ...context,
                parsedOptions: rule.parseOptions?.(context.options),
            });
        },
    } as DefinedRule;
};

/**
 * 定义规则的轻量工厂函数。
 *
 * 用于统一约束规则元数据、将 `parseOptions` 的返回类型强类型传导至 `run` / `fix`，
 * 并精确保留 `meta.id` 字面量与规则选项类型，供 `src/rules/index.ts` 自动汇总 `RuleOptionsMap`。
 */
export const defineRule: DefineRuleFn = ((rule?: Rule) => {
    if (rule !== undefined) {
        return wrapRule(rule);
    }
    return (inner: Rule) => wrapRule(inner);
}) as DefineRuleFn;
