import { runRuleTests } from '../../helpers/rule-tester.js';
import { uselessFragment } from '../../../src/rules/lint/useless-fragment.js';

runRuleTests(uselessFragment, {
    valid: [
        // 普通内部链接与节链接的 #fragment 有效，不应移除。
        '[[Foo#bar]]',
        '[[#bar]]',
        '[[Category:Foo]]',
        '[[File:Example.png]]',
        // 受保护上下文保持原样。
        '<nowiki>[[Category:Foo#bar]]</nowiki>',
        '<!-- [[Category:Foo#bar]] -->',
    ],
    invalid: [
        { input: '[[Category:Foo#bar]]', output: '[[Category:Foo]]' },
        { input: '[[File:Example.png#bar]]', output: '[[File:Example.png]]' },
    ],
});
