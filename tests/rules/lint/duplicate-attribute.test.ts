import { duplicateAttribute } from '../../../src/rules/lint/duplicate-attribute.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(duplicateAttribute, {
    valid: [
        '<span id="a" class="b">x</span>',
        // 同名属性取值不同时，上游仅提供 suggestions 而不提供 fix，应保持原样。
        '<span class="a" class="b">x</span>',
        '{|\n|-cory cory of sdsu\n| x\n|}',
        '{|\n|- class class="x"\n| x\n|}',
        '{|\n|- class="x" class="y" class="x"\n| x\n|}',
        '{|\n|- class="x" class=""\n| x\n|}',
        '{|\n|- class=x<!--保留--> class=x\n| x\n|}',
        '<nowiki>{|\n|- class=x class=x\n| x\n|}</nowiki>',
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
        { input: '<ref name="a" name="a">x</ref>', output: '<ref  name="a">x</ref>' },
        {
            input: '{|\n|- class="{{x}}" class="{{x}}"\n| x\n|}',
            output: '{|\n|-  class="{{x}}"\n| x\n|}',
        },
        { input: '{| hidden hidden\n|}', output: '{|  hidden\n|}' },
        {
            input: '{| class="x" class="x"\n|-cory cory of sdsu CLASS=y class="y"\n| colspan="2" colspan="2" | x\n|}',
            output: '{|  class="x"\n|-cory cory of sdsu  class="y"\n|  colspan="2" | x\n|}',
        },
        {
            input: '{|\n|- class="" class="" class=""\n| x\n|}',
            output: '{|\n|-   class=""\n| x\n|}',
        },
    ],
});
