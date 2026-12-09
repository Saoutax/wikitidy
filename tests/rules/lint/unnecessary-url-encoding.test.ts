import { runRuleTests } from '../../helpers/rule-tester.js';
import { unnecessaryUrlEncoding } from '../../../src/rules/lint/unnecessary-url-encoding.js';

runRuleTests(unnecessaryUrlEncoding, {
    valid: [
        '[[Foo Bar]]',
        // 保留必须编码的特殊字符（如 `[`、`]`、`|`、`{`、`}` 等）。
        '[[Foo%5BBar%5D]]',
        '[[Foo%7CBar]]',
        '[[File:Example.png|link=Foo Bar]]',
        // 受保护上下文保持原样。
        '<nowiki>[[Foo%20Bar]]</nowiki>',
        '<pre>[[Foo%20Bar]]</pre>',
        '<pre format="wikitext">[[Foo%20Bar]]</pre>',
        '<syntaxhighlight>[[Foo%20Bar]]</syntaxhighlight>',
        '<poem>[[Foo%20Bar]]</poem>',
        '<math>[[Foo%20Bar]]</math>',
        '<!-- [[Foo%20Bar]] -->',
    ],
    invalid: [
        { input: '[[Foo%20Bar]]', output: '[[Foo Bar]]' },
        {
            input: '[[File:Example.png|link=Foo%20Bar]]',
            output: '[[File:Example.png|link=Foo Bar]]',
        },
    ],
});
