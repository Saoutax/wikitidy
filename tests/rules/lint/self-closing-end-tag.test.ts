import { runRuleTests } from '../../helpers/rule-tester.js';
import { selfClosingEndTag } from '../../../src/rules/lint/self-closing-end-tag.js';

runRuleTests(selfClosingEndTag, {
    valid: [
        // 歧义自闭合标签仅提供 `suggestions`，应保持原样。
        '<b/>',
        '<span/>',
        // 普通未匹配闭合标签同样没有可自动应用的 `fix`。
        '</b>',
        '<b>x</b>',
        // 含多余斜杠但上游未提供 `fix` 的异常写法保持原样。
        '</b/ >',
        // 受保护上下文保持原样。
        '<nowiki></b/></nowiki>',
        '<!-- </b/> -->',
    ],
    invalid: [
        { input: '</b/>', output: '</b>' },
        { input: '</span/>', output: '</span>' },
        { input: '</b />', output: '</b >' },
        { input: '<b>x</b />', output: '<b>x</b >' },
    ],
});
