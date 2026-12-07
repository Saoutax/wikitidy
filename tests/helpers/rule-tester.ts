import { describe, expect, it } from 'vitest';
import type { Rule, RuleOptions, TidyOptions } from '../../src/core/types.js';
import { tidy } from '../../src/index.js';

/** 单条规则的正向（无需修改）测试用例。 */
export interface ValidCase {
    readonly input: string;
    readonly options?: RuleOptions;
}

/** 单条规则的反向（期望被修改）测试用例。 */
export interface InvalidCase {
    readonly input: string;
    readonly output: string;
    readonly options?: RuleOptions;
}

/** 单条规则的完整测试集。 */
export interface RuleCases {
    readonly valid?: ReadonlyArray<string | ValidCase>;
    readonly invalid?: readonly InvalidCase[];
}

/** 仅启用当前被测规则，屏蔽分类与安全性默认过滤策略。 */
const optionsFor = (rule: Rule, ruleOptions?: RuleOptions): TidyOptions => ({
    categories: { style: 'off', lint: 'off', hygiene: 'off' },
    allowUnsafe: true,
    rules: {
        [rule.meta.id]: ruleOptions === undefined ? 'on' : ['on', ruleOptions],
    },
});

/**
 * 类似 ESLint `RuleTester` 的单规则测试套件：
 *
 * - 所有 `valid` 用例必须原样透传（`code === input` 且 `changed === false`）；
 * - 所有 `invalid` 用例必须精确产出 `output` 并记录规则 ID；
 * - 所有 `invalid` 产出必须满足二次执行幂等性。
 */
export const runRuleTests = (rule: Rule, cases: RuleCases): void => {
    describe(rule.meta.id, () => {
        for (const raw of cases.valid ?? []) {
            const testCase: ValidCase = typeof raw === 'string' ? { input: raw } : raw;
            it(`valid: ${JSON.stringify(testCase.input)}`, () => {
                const result = tidy(testCase.input, optionsFor(rule, testCase.options));
                expect(result.code).toBe(testCase.input);
                expect(result.changed).toBe(false);
                expect(result.appliedRules).not.toContain(rule.meta.id);
            });
        }

        for (const invalidCase of cases.invalid ?? []) {
            const { input, output, options } = invalidCase;
            it(`invalid: ${JSON.stringify(input)} -> ${JSON.stringify(output)}`, () => {
                const config = optionsFor(rule, options);
                const first = tidy(input, config);
                expect(first.code).toBe(output);
                expect(first.appliedRules).toContain(rule.meta.id);

                const second = tidy(first.code, config);
                expect(second.code).toBe(first.code);
                expect(second.changed).toBe(false);
            });
        }
    });
};
