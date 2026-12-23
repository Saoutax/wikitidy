import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import type { RuleOptionsOf } from '../../src/core/define-rule.js';
import type { Rule, RuleOptions, TidyOptions } from '../../src/core/types.js';
import { tidy } from '../../src/index.js';

type CaseOptions<TOptions> = [TOptions] extends [never]
    ? { readonly options?: never }
    : { readonly options?: TOptions };

/** 单条规则的正向（无需修改）测试用例。 */
export type ValidCase<TOptions = RuleOptions> = {
    readonly input: string;
} & CaseOptions<TOptions>;

/** 单条规则的反向（期望被修改）测试用例。 */
export type InvalidCase<TOptions = RuleOptions> = {
    readonly input: string;
    readonly output: string;
    /** 期望的 `warnings`（默认为空数组：规则补丁不应被引擎过滤）。 */
    readonly expectedWarnings?: readonly string[];
} & CaseOptions<TOptions>;

/** 单条规则的完整测试集。 */
export interface RuleCases<TOptions = RuleOptions> {
    readonly valid?: ReadonlyArray<string | ValidCase<TOptions>>;
    readonly invalid?: ReadonlyArray<InvalidCase<TOptions>>;
}

/** 仅启用当前被测规则，屏蔽分类与安全性默认过滤策略。 */
const optionsFor = (rule: Rule, ruleOptions?: RuleOptions): TidyOptions => ({
    parserConfig: Parser.getConfig(),
    categories: { style: 'off', lint: 'off', hygiene: 'off' },
    allowUnsafe: true,
    rules: {
        [rule.meta.id]: ruleOptions === undefined ? 'on' : ['on', ruleOptions],
    },
});

/**
 * 类似 ESLint `RuleTester` 的单规则测试套件：
 *
 * - 所有 `valid` 用例必须原样透传（`code === input`、`changed === false`、
 *   `appliedRules` 为空、无 `warnings`），且二次执行同样原样透传；
 * - 所有 `invalid` 用例必须精确产出 `output`、`appliedRules` 恰为本规则，
 *   `warnings` 与 `expectedWarnings`（默认空）一致；
 * - 所有 `invalid` 产出必须满足二次执行幂等性。
 */
export const runRuleTests = <TRule extends Rule>(
    rule: TRule,
    cases: RuleCases<RuleOptionsOf<TRule>>,
): void => {
    describe(rule.meta.id, () => {
        for (const raw of cases.valid ?? []) {
            const testCase = typeof raw === 'string' ? { input: raw } : raw;
            it(`valid: ${JSON.stringify(testCase.input)}`, () => {
                const config = optionsFor(rule, testCase.options as RuleOptions | undefined);
                const result = tidy(testCase.input, config);
                expect(result.code).toBe(testCase.input);
                expect(result.changed).toBe(false);
                expect(result.appliedRules).toEqual([]);
                expect(result.warnings).toEqual([]);

                const second = tidy(result.code, config);
                expect(second.code).toBe(testCase.input);
                expect(second.changed).toBe(false);
                expect(second.appliedRules).toEqual([]);
                expect(second.warnings).toEqual([]);
            });
        }

        for (const invalidCase of cases.invalid ?? []) {
            const { input, output, options, expectedWarnings = [] } = invalidCase;
            it(`invalid: ${JSON.stringify(input)} -> ${JSON.stringify(output)}`, () => {
                const config = optionsFor(rule, options as RuleOptions | undefined);
                const first = tidy(input, config);
                expect(first.code).toBe(output);
                expect(first.changed).toBe(true);
                expect(first.appliedRules).toEqual([rule.meta.id]);
                expect(first.warnings).toEqual(expectedWarnings);

                const second = tidy(first.code, config);
                expect(second.code).toBe(first.code);
                expect(second.changed).toBe(false);
                expect(second.appliedRules).toEqual([]);
                expect(second.warnings).toEqual([]);
            });
        }
    });
};
