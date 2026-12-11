import { closingVoidTag } from '../../../src/rules/lint/closing-void-tag.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(closingVoidTag, {
    valid: [
        // 合法空元素开始/自闭合写法保持原样。
        '<br>',
        '<br />',
        '<hr/>',
        '<wbr>',
        // 非空元素的闭合兼自闭合写法归 lint/self-closing-end-tag 处理。
        '</b/>',
        '</div/>',
        // 歧义自闭合标签仅提供 suggestions，保持原样。
        '<b/>',
        '<span/>',
        // 普通未匹配闭合标签保持原样。
        '</b>',
        '<div>x</div>',
        // 受保护上下文保持原样。
        '<nowiki></br></nowiki>',
        '<pre></hr></pre>',
        '<pre format="wikitext"></br/></pre>',
        '<syntaxhighlight></wbr></syntaxhighlight>',
        '<poem></br></poem>',
        '<math></hr></math>',
        '<!-- </br> -->',
        '<!-- </hr/> -->',
    ],
    invalid: [
        { input: '</br>', output: '<br>' },
        { input: '</BR>', output: '<BR>' },
        { input: '</br/>', output: '<br/>' },
        { input: '</br />', output: '<br />' },
        { input: '</hr>', output: '<hr>' },
        { input: '</hr/>', output: '<hr/>' },
        { input: '</wbr>', output: '<wbr>' },
        { input: '</wbr/>', output: '<wbr/>' },
        { input: '甲</br>乙</hr>丙</wbr>丁', output: '甲<br>乙<hr>丙<wbr>丁' },
    ],
});
