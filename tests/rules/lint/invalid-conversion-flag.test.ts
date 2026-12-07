import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { runRuleTests } from '../../helpers/rule-tester.js';
import { invalidConversionFlag } from '../../../src/rules/lint/invalid-conversion-flag.js';

runRuleTests(invalidConversionFlag, {
    valid: [
        '-{H|foo}-',
        '-{zh-hans:甲;zh-hant:乙}-',
        // 完全未知的标志仅提供 suggestions，应保持原样。
        '-{x|foo}-',
        // 受保护上下文保持原样。
        '<nowiki>-{h|foo}-</nowiki>',
        '<syntaxhighlight>-{h|foo}-</syntaxhighlight>',
        '<math>-{h|foo}-</math>',
        '<!-- -{h|foo}- -->',
        // `<pre>` 逐字显示但上游仍会报诊断，须跳过（含嵌套在其他扩展标签内）。
        '<pre>-{h|foo}-</pre>',
        '<poem><pre>-{h|foo}-</pre></poem>',
        '<ref><pre>-{h|foo}-</pre></ref>',
    ],
    invalid: [
        { input: '-{h|foo}-', output: '-{H|foo}-' },
        { input: '-{a|foo}-', output: '-{A|foo}-' },
    ],
});

describe('lint/invalid-conversion-flag default safety', () => {
    const sample = '-{h|foo}-';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'lint/invalid-conversion-flag': 'on' } });
        expect(result.code).toBe('-{H|foo}-');
        expect(result.changed).toBe(true);
    });
});
