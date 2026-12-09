import { duplicateAttribute } from '../../../src/rules/lint/duplicate-attribute.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(duplicateAttribute, {
    valid: [
        '<span id="a" class="b">x</span>',
        // 同名属性取值不同时，上游仅提供 suggestions 而不提供 fix，应保持原样。
        '<span class="a" class="b">x</span>',
        // 受保护上下文保持原样。
        '<nowiki><span id="a" id="a">x</span></nowiki>',
        '<pre><span id="a" id="a">x</span></pre>',
        '<pre format="wikitext"><span id="a" id="a">x</span></pre>',
        '<syntaxhighlight><span id="a" id="a">x</span></syntaxhighlight>',
        '<poem><span id="a" id="a">x</span></poem>',
        '<math><span id="a" id="a">x</span></math>',
        '<!-- <span id="a" id="a">x</span> -->',
    ],
    invalid: [
        // 上游 fix 删除重复属性但保留其前导空格，输出中的双空格属上游 fix 的忠实应用；
        // 标签属性内部在 trailing-whitespace 中受保护（html-attrs），故该残留空格不会被清理。
        { input: '<span id="a" id="a">x</span>', output: '<span  id="a">x</span>' },
        { input: '<span id="" id="a">x</span>', output: '<span  id="a">x</span>' },
    ],
});
