import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidyAst } from '../../../src/index.js';
import { extlinkSpace } from '../../../src/rules/style/extlink-space.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(extlinkSpace, {
    valid: [
        '[https://example.com]',
        '[https://example.com 示例链接]',
        '[https://example.com {{模板}} 文本]',
        '[https://example.com <!--注释-->文本]',
        '[https://example.com\t] [https://example.org]',
        '[https://example.com\t<!--注释-->] [https://example.org]',
        '[https://example.com\t<nowiki/>]',
        '<nowiki>[https://example.com   不改写]</nowiki>',
        '<pre>[https://example.com   不改写]</pre>',
        '<pre format="wikitext">[https://example.com   不改写]</pre>',
        '<syntaxhighlight>[https://example.com   不改写]</syntaxhighlight>',
        '<poem>a [https://example.com   不改写]</poem>',
        '<math>[https://example.com   不改写]</math>',
        '<!-- [https://example.com   不改写] -->',
    ],
    invalid: [
        {
            input: '[https://example.com   示例链接]',
            output: '[https://example.com 示例链接]',
        },
        {
            input: '[https://example.com\t示例链接]',
            output: '[https://example.com 示例链接]',
        },
        {
            input: '[https://example.com \t  {{模板}} 文本]',
            output: '[https://example.com {{模板}} 文本]',
        },
        {
            input: '[https://example.com   <!--注释-->文本]',
            output: '[https://example.com <!--注释-->文本]',
        },
        {
            input: '[https://example.com  <!--注释-->] [https://example.org]',
            output: '[https://example.com <!--注释-->] [https://example.org]',
        },
        {
            input: '[https://example.com   ]',
            output: '[https://example.com]',
        },
        {
            input: '参见 [https://example.com   此处] 与 [https://example.org  ]。',
            output: '参见 [https://example.com 此处] 与 [https://example.org]。',
        },
        // `<ref>` 与模板参数内的外部链接仍正常整理。
        {
            input: '<ref>[https://example.com   引用]</ref>',
            output: '<ref>[https://example.com 引用]</ref>',
        },
        {
            input: '{{t|[https://example.com   文本]}}',
            output: '{{t|[https://example.com 文本]}}',
        },
    ],
});

describe('style/extlink-space per-AST custom protocol config', () => {
    it('respects custom protocol config bound to the AST in tidyAst', () => {
        const baseConfig = Parser.getConfig();
        const customConfig = {
            ...baseConfig,
            protocol: `${baseConfig.protocol}|customproto://`,
        };
        const options = {
            parserConfig: customConfig,
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'style/extlink-space': 'on' } as const,
        };

        const root = Parser.parse(
            '[customproto://example.com   示例]',
            false,
            undefined,
            customConfig,
        );
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '[customproto://example.com 示例]',
            changed: true,
            appliedRules: ['style/extlink-space'],
            warnings: [],
        });

        const second = tidyAst(root, options);
        expect(second).toEqual({
            code: first.code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
