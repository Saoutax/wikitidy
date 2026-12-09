import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { unescapedQueryEqual } from '../../../src/rules/lint/unescaped-query-equal.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(unescapedQueryEqual, {
    valid: [
        '{{cite web|url=https://example.com?a=1}}',
        '{{cite web|https://example.com?a{{=}}1}}',
        '{{cite web|foo=bar}}',
        // 受保护上下文保持原样。
        '<nowiki>{{cite web|https://example.com?a=1}}</nowiki>',
        '<pre>{{cite web|https://example.com?a=1}}</pre>',
        '<pre format="wikitext">{{cite web|https://example.com?a=1}}</pre>',
        '<syntaxhighlight>{{cite web|https://example.com?a=1}}</syntaxhighlight>',
        '<poem>{{cite web|https://example.com?a=1}}</poem>',
        '<math>{{cite web|https://example.com?a=1}}</math>',
        '<!-- {{cite web|https://example.com?a=1}} -->',
    ],
    invalid: [
        {
            input: '{{cite web|https://example.com?a=1}}',
            output: '{{cite web|https://example.com?a{{=}}1}}',
        },
    ],
});

describe('lint/unescaped-query-equal convergence', () => {
    // 上游诊断每遍 lint() 仅修复“当前参数分隔处的一个 =”，多 `=` 时需多次执行至收敛，
    // 因此该用例不走 runRuleTests 的单遍幂等断言，而是显式验证多次执行的收敛行为。
    it('converges after multiple passes for multiple unescaped "="', () => {
        const config = {
            allowUnsafe: true,
            rules: { 'lint/unescaped-query-equal': 'on' },
        } as const;
        const first = tidy('{{cite web|https://example.com?a=1&b=2}}', config);
        expect(first.code).toBe('{{cite web|https://example.com?a{{=}}1&b=2}}');

        const second = tidy(first.code, config);
        expect(second.code).toBe('{{cite web|https://example.com?a{{=}}1&b{{=}}2}}');

        const third = tidy(second.code, config);
        expect(third.code).toBe(second.code);
        expect(third.changed).toBe(false);
    });
});

describe('lint/unescaped-query-equal default safety', () => {
    const sample = '{{cite web|https://example.com?a=1}}';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'lint/unescaped-query-equal': 'on' } });
        expect(result.code).toBe('{{cite web|https://example.com?a{{=}}1}}');
        expect(result.changed).toBe(true);
    });
});
