import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { createTidier, tidy, tidyAst } from '../../../src/index.js';
import { maxBlankLines } from '../../../src/rules/style/max-blank-lines.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(maxBlankLines, {
    valid: [
        '',
        'A\nB',
        'A\n\nB',
        '\n\n\n',
        ' \n\n\n\t\n\n\n ',
        '\n\n\nA\n\n\n',
        '\t\n\n\n{{T}}\n\n\n \n',
        '== H ==\n\n\n\n',
        'A\n \n\nB',
        'A\n\t\n\nB',
        'A\n \t\n\nB',
        'A\n\u00a0\n\nB\n\u3000\n\nC',
        ' pre\n \n more',
        '== H ==\n \n\n\nB',
        '== H ==\n\t\n\n\nB',
        { input: 'A\n\n\nB', options: { max: 2 } },
        { input: 'A\n\n\nB', options: { max: Number.MAX_SAFE_INTEGER } },
        '{{T|a=x\n\n\ny}}',
        '{{{a|x\n\n\ny}}}',
        '{{#if:x|a\n\n\nb|c}}',
        '[[A|x\n\n\ny]]',
        '{|\n| x\n\n\ny\n|}',
        '<!--x\n\n\ny-->',
        ...['nowiki', 'pre', 'syntaxhighlight', 'poem', 'math', 'gallery', 'imagemap', 'ref'].map(
            (tag) => `<${tag}>x\n\n\ny</${tag}>`,
        ),
    ],
    invalid: [
        { input: 'A\n\n\nB\n\n\n\nC', output: 'A\n\nB\n\nC' },
        { input: 'A\n\n\n\n\nB', output: 'A\n\n\nB', options: { max: 2 } },
        { input: `A${'\n'.repeat(10000)}B`, output: 'A\n\nB' },
        { input: ' \n\n\nA\n\n\nB\n\n\n\t', output: ' \n\n\nA\n\nB\n\n\n\t' },
        { input: 'A\r\n\r\n\r\nB\r\n', output: 'A\n\nB\n' },
        { input: 'A\n\n\n \n\n\nB', output: 'A\n\n \n\nB' },
        { input: ' pre\n \n more\n\n\n next', output: ' pre\n \n more\n\n next' },
        { input: '{{T}}\n\n\n[[A]]', output: '{{T}}\n\n[[A]]' },
        { input: '<div>A\n\n\nB</div>', output: '<div>A\n\nB</div>' },
        { input: 'A\n\n\n<!--x\n\n\ny-->\n\n\nB', output: 'A\n\n<!--x\n\n\ny-->\n\nB' },
        { input: 'A\n\n\n== H ==\n\n\nB', output: 'A\n\n== H ==\n\nB' },
        { input: '== H == <!--c-->\n\n\nB', output: '== H == <!--c-->\n\nB' },
        { input: '== H ==\n\n\n\n== I ==', output: '== H ==\n\n\n== I ==', options: { max: 2 } },
        ...[
            '* x',
            '# x',
            '; x',
            ': x',
            '== H ==',
            '----',
            '{|\n|x\n|}',
            '<!--c-->* x',
            '<!--c--> x',
            '<!--c-->{{T}}',
        ].map((line) => ({ input: `A\n\n\n${line}`, output: `A\n\n${line}` })),
    ],
});

describe('style/max-blank-lines 配置与 AST', () => {
    const options = { rules: { 'style/max-blank-lines': 'on' } } as const;
    it('仅显式启用时生效', () => {
        const input = 'A\n\n\nB';
        expect(tidy(input).code).toBe(input);
        expect(tidy(input, { allowUnsafe: true }).code).toBe(input);
        expect(tidy(input, options).code).toBe('A\n\nB');
    });
    it.each([0, -1, 1.5, Number.NaN, Infinity, -Infinity, '2', false, null, {}, []])(
        '拒绝非法上限 %j',
        (max) => {
            const config = {
                rules: { 'style/max-blank-lines': ['on', { max: max as number }] },
            } as const;
            expect(() => createTidier(config)).toThrow(TypeError);
            expect(() => tidy('', config)).toThrow(TypeError);
        },
    );
    it('原地修改标题后的间距，重复执行及重解析后均稳定', () => {
        const root = Parser.parse('== H ==\n\n\nB');
        const code = '== H ==\n\nB';
        expect(tidyAst(root, options)).toEqual({
            code,
            changed: true,
            appliedRules: ['style/max-blank-lines'],
            warnings: [],
        });
        expect(root.toString()).toBe(code);
        for (const ast of [root, Parser.parse(code)]) {
            expect(tidyAst(ast, options)).toEqual({
                code,
                changed: false,
                appliedRules: [],
                warnings: [],
            });
        }
    });
    it('传入非根子树时跳过', () => {
        const root = Parser.parse('{{T|a=x\n\n\ny}}');
        const value = root.querySelector('parameter-value');
        if (!value) {
            throw new Error('未找到参数值');
        }
        expect(tidyAst(value, options)).toEqual({
            code: 'x\n\n\ny',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
