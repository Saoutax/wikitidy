import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { runRuleTests } from '../../helpers/rule-tester.js';
import { unbalancedHeadingQuote } from '../../../src/rules/lint/unbalanced-heading-quote.js';

runRuleTests(unbalancedHeadingQuote, {
    valid: [
        "== ''Title'' ==",
        "== '''Title''' ==",
        // 引号后仍有文本或存在多组引号时，上游仅提供 suggestions 而不提供 fix。
        "== '' Title ==",
        // 受保护上下文保持原样。
        "<nowiki>== Title '' ==</nowiki>",
        "<pre>== Title '' ==</pre>",
        '<pre format="wikitext">\n== Title \'\' ==\n</pre>',
        "<syntaxhighlight>== Title '' ==</syntaxhighlight>",
        "<poem>\n== Title '' ==\n</poem>",
        "<math>== Title '' ==</math>",
        "<!-- == Title '' == -->",
    ],
    invalid: [
        { input: "== Title '' ==", output: '== Title  ==' },
        { input: "== Title ''' ==", output: '== Title  ==' },
    ],
});

describe('lint/unbalanced-heading-quote default safety', () => {
    const sample = "== Title '' ==";

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'lint/unbalanced-heading-quote': 'on' } });
        // 全流水线下 heading-space 会随后规范化标题内侧空格（`== Title  ==` -> `== Title ==`）。
        expect(result.code).toBe('== Title ==');
        expect(result.changed).toBe(true);
    });
});
