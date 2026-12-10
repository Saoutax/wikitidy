import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { headingBlankLines } from '../../../src/rules/style/heading-blank-lines.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(headingBlankLines, {
    valid: [
        '== 标题 ==\n正文',
        '前文\n\n== 标题 ==\n正文',
        '== 一级 ==\n=== 二级 ===\n正文',
        '== 一级 ==\n\n=== 二级 ===\n正文',
        '\n\n== 标题 ==\n正文\n\n',
        '<nowiki>\n前文\n== 标题 ==\n\n正文\n</nowiki>',
        '<pre>\n前文\n== 标题 ==\n\n正文\n</pre>',
        '<!--\n前文\n== 标题 ==\n-->',
        '<syntaxhighlight>\n前文\n== 标题 ==\n\n正文\n</syntaxhighlight>',
        '<poem>\n前文\n== 标题 ==\n\n正文\n</poem>',
        '<math>== 标题 ==</math>',
        '{{模板|\n前文\n== 标题 ==\n}}',
        // 标题后直至文档末尾仅剩分类节点与空白时，保留分类前空行
        '== 标题 ==\n\n[[Category:A]]',
        '== 标题 ==\n\n[[Category:A]]\n[[Category:B]]\n',
        // 标题前后存在含行首空格的保护空白行时，保持原样且不误增空行
        '正文\n   \n== 标题 ==\n正文',
        ' pre\n   \n== 标题 ==\n正文',
        '== 标题 ==\n   \n正文',
        {
            input: '== 标题 ==\n   \n正文',
            options: { after: 1 },
        },
        {
            input: '== 一级 ==\n   \n=== 二级 ===\n正文',
            options: { before: 1, after: 0, allowConsecutive: false },
        },
        {
            input: '== 一级 ==<!-- c -->\n   \n正文',
            options: { after: 1 },
        },
        {
            input: '== 标题 ==\n[[Category:A]]',
            options: { after: 1 },
        },
        {
            input: '前文\n\n== 标题 ==\n\n正文',
            options: { before: 1, after: 1 },
        },
        {
            input: '前文\n== 标题 ==\n正文',
            options: { before: 0, after: 0 },
        },
    ],
    invalid: [
        {
            input: '前文\n== 标题 ==\n正文',
            output: '前文\n\n== 标题 ==\n正文',
        },
        {
            input: '前文\n\n\n== 标题 ==\n\n正文',
            output: '前文\n\n== 标题 ==\n正文',
        },
        {
            input: '前文\n== 标题 ==\n\n正文',
            output: '前文\n\n== 标题 ==\n正文',
            options: { before: 1, after: 0 },
        },
        {
            input: '前文\n== 标题 ==\n正文',
            output: '前文\n\n== 标题 ==\n\n正文',
            options: { before: 1, after: 1 },
        },
        {
            input: '前文\n\n== 标题 ==\n\n正文',
            output: '前文\n== 标题 ==\n正文',
            options: { before: 0, after: 0 },
        },
        {
            input: '== 一级 ==\n=== 二级 ===\n正文',
            output: '== 一级 ==\n\n=== 二级 ===\n正文',
            options: { before: 1, after: 0, allowConsecutive: false },
        },
        {
            input: '== 一级 ==\n\n\n=== 二级 ===\n正文',
            output: '== 一级 ==\n\n=== 二级 ===\n正文',
            options: { before: 1, after: 0, allowConsecutive: false },
        },
    ],
});

describe('style/heading-blank-lines options validation', () => {
    it('rejects invalid before/after/allowConsecutive options', () => {
        expect(() =>
            tidy('前文\n== 标题 ==', {
                rules: { 'style/heading-blank-lines': ['on', { before: 2 as 1 }] },
            }),
        ).toThrow(TypeError);

        expect(() =>
            tidy('前文\n== 标题 ==', {
                rules: { 'style/heading-blank-lines': ['on', { after: -1 as 0 }] },
            }),
        ).toThrow(TypeError);

        expect(() =>
            tidy('前文\n== 标题 ==', {
                rules: {
                    'style/heading-blank-lines': [
                        'on',
                        { allowConsecutive: 'no' as unknown as boolean },
                    ],
                },
            }),
        ).toThrow(TypeError);
    });
});

describe('style/heading-blank-lines default policy', () => {
    const sample = '前文\n== 标题 ==\n正文';

    it('is disabled by default even when style category is enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { style: 'on' } }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'style/heading-blank-lines': 'on' } });
        expect(result.code).toBe('前文\n\n== 标题 ==\n正文');
        expect(result.changed).toBe(true);
    });
});
