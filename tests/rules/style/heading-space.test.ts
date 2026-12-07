import { runRuleTests } from '../../helpers/rule-tester.js';
import { headingSpace } from '../../../src/rules/style/heading-space.js';

runRuleTests(headingSpace, {
    valid: [
        // 已包含标准空格。
        '== 标题 ==',
        '=== 层级 ===',
        // `<nowiki>` 节点外侧的空格位于其外部，不会改写内部内容。
        '== <nowiki>a</nowiki> ==',
        // 纯空白标题保持原样，避免在 `"never"` 模式下粘连成 `====`。
        '== ==',
        { input: '== ==', options: { spacing: 'never' } },
        // 非标题文本。
        '普通段落',
        // `"never"` 模式下首尾含 `=` 的标题保留单个空格以维持语义。
        { input: '== =a= ==', options: { spacing: 'never' } },
        { input: '= == = =', options: { spacing: 'never' } },
    ],
    invalid: [
        { input: '==标题==', output: '== 标题 ==' },
        { input: '==标题 ==', output: '== 标题 ==' },
        { input: '===层级===', output: '=== 层级 ===' },
        // 仅包含注释或内嵌注释的标题均应按规范保留或移除外侧空格。
        { input: '==<!--c-->==', output: '== <!--c--> ==' },
        { input: '==标<!--c-->题==', output: '== 标<!--c-->题 ==' },
        // `<nowiki>` 内容（含自身的 `==`）应原样保留。
        { input: '==<nowiki>==</nowiki>==', output: '== <nowiki>==</nowiki> ==' },
        // 显式开启 `"never"` 模式。
        { input: '== 标题 ==', output: '==标题==', options: { spacing: 'never' } },
        { input: '== <!--c--> ==', output: '==<!--c-->==', options: { spacing: 'never' } },
        { input: '== 标<!--c-->题 ==', output: '==标<!--c-->题==', options: { spacing: 'never' } },
        // 标题首尾含 `=` 时在 `"never"` 模式下保留单个空格以防改变标题层级。
        { input: '==  =a=  ==', output: '== =a= ==', options: { spacing: 'never' } },
        { input: '=== = =', output: '= == = =', options: { spacing: 'never' } },
    ],
});
