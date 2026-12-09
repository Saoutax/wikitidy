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
        // void 元素上游 fix 为 open 形态（转为开始标签），会凭空插入元素，必须排除。
        '</hr/>',
        '</br/>',
        'a</hr/>b',
        // 受保护上下文保持原样。
        '<nowiki></b/></nowiki>',
        '<pre></b/></pre>',
        '<pre format="wikitext"></b/></pre>',
        '<syntaxhighlight></b/></syntaxhighlight>',
        '<poem></b/></poem>',
        '<math></b/></math>',
        '<!-- </b/> -->',
    ],
    invalid: [
        { input: '</b/>', output: '</b>' },
        { input: '</span/>', output: '</span>' },
        // 上游 fix 仅删除 `>` 前的 `/`，`/` 前的空格属上游 fix 的忠实应用，渲染无影响。
        { input: '</b />', output: '</b >' },
        { input: '<b>x</b />', output: '<b>x</b >' },
    ],
});
