import { runRuleTests } from '../../helpers/rule-tester.js';
import { duplicateAttribute } from '../../../src/rules/lint/duplicate-attribute.js';

runRuleTests(duplicateAttribute, {
    valid: [
        '<span id="a" class="b">x</span>',
        // 同名属性取值不同时，上游仅提供 suggestions 而不提供 fix，应保持原样。
        '<span class="a" class="b">x</span>',
        // 受保护上下文保持原样。
        '<nowiki><span id="a" id="a">x</span></nowiki>',
        '<!-- <span id="a" id="a">x</span> -->',
    ],
    invalid: [
        { input: '<span id="a" id="a">x</span>', output: '<span  id="a">x</span>' },
        { input: '<span id="" id="a">x</span>', output: '<span  id="a">x</span>' },
    ],
});
