import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { runRuleTests } from '../../helpers/rule-tester.js';
import { inlineTablePipe } from '../../../src/rules/lint/inline-table-pipe.js';

runRuleTests(inlineTablePipe, {
    valid: [
        '{|\n| a || b\n|}',
        // 单个 `|` 仅提供 suggestions，不自动替换。
        '{|\n| a\nb | c\n|}',
        // 受保护上下文保持原样。
        '<nowiki>{|\n| a\nb || c\n|}</nowiki>',
        '<pre>{|\n| a\nb || c\n|}</pre>',
        '<pre format="wikitext">{|\n| a\nb || c\n|}</pre>',
        '<syntaxhighlight>{|\n| a\nb || c\n|}</syntaxhighlight>',
        '<poem>{|\n| a\nb || c\n|}</poem>',
        '<math>{|a || b|}</math>',
        '<!-- {|\n| a\nb || c\n|} -->',
    ],
    invalid: [
        { input: '{|\n| a\nb || c\n|}', output: '{|\n| a\nb \n| c\n|}' },
        { input: '{|\n! a\nb || c\n|}', output: '{|\n! a\nb \n! c\n|}' },
        { input: '{|\n|+ a\nb || c\n|}', output: '{|\n|+ a\nb \n|+ c\n|}' },
    ],
});

describe('lint/inline-table-pipe default safety', () => {
    const sample = '{|\n| a\nb || c\n|}';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'lint/inline-table-pipe': 'on' } });
        // 全流水线下 trailing-whitespace 会一并清掉 `b ` 的行尾空格。
        expect(result.code).toBe('{|\n| a\nb\n| c\n|}');
        expect(result.changed).toBe(true);
    });
});
