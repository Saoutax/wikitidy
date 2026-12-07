import { extlinkSpace } from '../../../src/rules/style/extlink-space.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(extlinkSpace, {
    valid: [
        '[https://example.com]',
        '[https://example.com 示例链接]',
        '[https://example.com {{模板}} 文本]',
        '[https://example.com <!--注释-->文本]',
        '<nowiki>[https://example.com   不改写]</nowiki>',
        '<pre>[https://example.com   不改写]</pre>',
        '<syntaxhighlight>[https://example.com   不改写]</syntaxhighlight>',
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
            input: '[https://example.com   ]',
            output: '[https://example.com]',
        },
        {
            input: '参见 [https://example.com   此处] 与 [https://example.org  ]。',
            output: '参见 [https://example.com 此处] 与 [https://example.org]。',
        },
    ],
});
