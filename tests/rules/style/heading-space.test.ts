import { headingSpace } from '../../../src/rules/style/heading-space.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(headingSpace, {
    valid: [
        // 已包含标准空格。
        '== 标题 ==',
        '=== 层级 ===',
        // `<nowiki>` 节点外侧的空格位于其外部，不会改写内部内容。
        '== <nowiki>a</nowiki> ==',
        // 受保护上下文内部保持原样（含 `<pre format="wikitext">` 与 `<poem>`）。
        '<nowiki>==标题==</nowiki>',
        '<pre>==标题==</pre>',
        '<pre format="wikitext">\n==标题==\n</pre>',
        '<syntaxhighlight>==标题==</syntaxhighlight>',
        '<math>==标题==</math>',
        '<poem>\n==标题==\n</poem>',
        '<!-- ==标题== -->',
        // 纯空白标题保持原样，避免在 `"never"` 模式下粘连成 `====`。
        '== ==',
        { input: '== ==', options: { spacing: 'never' } },
        '==<!--c-->==',
        '==  <!--c--> ==',
        '==<!--a-->==正文==<!--b-->==',
        { input: '== <!--c--> ==', options: { spacing: 'never' } },
        { input: '== \t<!--a--> <!--b--> ==', options: { spacing: 'never' } },
        { input: '== <!--a-->==正文==<!--b--> ==', options: { spacing: 'never' } },
        // 非标题文本。
        '普通段落',
        // `"never"` 模式下首尾含 `=` 的标题保留单个空格以维持语义；
        // 按 MediaWiki 左右等号取较小值规则，`= == = =` 为 1 级标题（正文 `== =`）。
        { input: '== =a= ==', options: { spacing: 'never' } },
        { input: '= == = =', options: { spacing: 'never' } },
    ],
    invalid: [
        { input: '==标题==', output: '== 标题 ==' },
        { input: '==标题 ==', output: '== 标题 ==' },
        { input: '===层级===', output: '=== 层级 ===' },
        // 标题有实质内容时，内嵌注释保持原样。
        { input: '==标<!--c-->题==', output: '== 标<!--c-->题 ==' },
        // `<nowiki>` 内容（含自身的 `==`）应原样保留。
        { input: '==<nowiki>==</nowiki>==', output: '== <nowiki>==</nowiki> ==' },
        // 显式开启 `"never"` 模式。
        { input: '== 标题 ==', output: '==标题==', options: { spacing: 'never' } },
        { input: '== 标<!--c-->题 ==', output: '==标<!--c-->题==', options: { spacing: 'never' } },
        {
            input: '==   <!--a-->==正文==<!--b-->   ==',
            output: '== <!--a-->==正文==<!--b--> ==',
            options: { spacing: 'never' },
        },
        // 标题首尾含 `=` 时在 `"never"` 模式下保留单个空格以防改变标题层级；
        // `=== = =` 左右等号数分别为 3 与 1，按 MediaWiki 规范为 1 级标题（正文 `== = `）。
        { input: '==  =a=  ==', output: '== =a= ==', options: { spacing: 'never' } },
        { input: '=== = =', output: '= == = =', options: { spacing: 'never' } },
    ],
});
