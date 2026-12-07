import { runRuleTests } from '../../helpers/rule-tester.js';
import { invalidImageParameter } from '../../../src/rules/lint/invalid-image-parameter.js';

runRuleTests(invalidImageParameter, {
    valid: [
        '[[File:Example.png|thumb|100px]]',
        '<gallery>\nFile:Example.png|图注\n</gallery>',
        // 受保护上下文保持原样。
        '<nowiki>[[File:Example.png|frame|100px]]</nowiki>',
        '<!-- [[File:Example.png|frame|100px]] -->',
    ],
    invalid: [
        { input: '[[File:Example.png|frame|100px]]', output: '[[File:Example.png|frame]]' },
        {
            input: '<gallery>\nFile:Example.png|100px\n</gallery>',
            output: '<gallery>\nFile:Example.png\n</gallery>',
        },
    ],
});
