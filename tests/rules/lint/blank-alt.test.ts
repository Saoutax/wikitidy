import { runRuleTests } from '../../helpers/rule-tester.js';
import { blankAlt } from '../../../src/rules/lint/blank-alt.js';

runRuleTests(blankAlt, {
    valid: [
        '[[File:Example.png|alt=描述文本]]',
        '[[File:Example.png|thumb]]',
        // 受保护上下文保持原样。
        '<nowiki>[[File:Example.png|alt=]]</nowiki>',
        '<!-- [[File:Example.png|alt=]] -->',
    ],
    invalid: [{ input: '[[File:Example.png|alt=]]', output: '[[File:Example.png]]' }],
});
