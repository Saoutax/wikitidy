import { redundantLinkPipe } from '../../../src/rules/hygiene/redundant-link-pipe.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(redundantLinkPipe, {
    valid: [
        // 链接与显示文本不同。
        '[[a|b]]',
        // 锚点链接：`[[#sec]]` 会连同 `#` 一并显示，而显式管道符不会。
        '[[#sec|#sec]]',
        '[[Foo#sec|Foo]]',
        '[[Foo#sec|Foo#sec]]',
        '[[Foo#|Foo]]',
        // 文件与分类链接并非普通内部链接。
        '[[File:X.png|X.png]]',
        '[[Category:X|X]]',
        // 百分号转义会在渲染时解码。
        '[[a%20b|a%20b]]',
        // 显示文本含首尾空白。
        '[[Foo| Foo ]]',
        // 无效标题。
        '[[a<b|a<b]]',
        // 显示文本中包含嵌套或复杂节点。
        '[[a|{{t}}]]',
        '[[a|a<!--c-->]]',
        // 前导冒号会隐藏命名空间前缀或改变分类语义。
        '[[:Category:X|:Category:X]]',
        '[[:Category:X|Category:X]]',
        // 已是最简形式。
        '[[a]]',
        // 受保护上下文保持原样。
        '<nowiki>[[a|a]]</nowiki>',
        '<pre>[[a|a]]</pre>',
        '<pre format="wikitext">[[a|a]]</pre>',
        '<syntaxhighlight>[[a|a]]</syntaxhighlight>',
        '<poem>[[a|a]]</poem>',
        '<math>[[a|a]]</math>',
        '<!-- [[a|a]] -->',
    ],
    invalid: [
        { input: '[[目标|目标]]', output: '[[目标]]' },
        { input: '[[Foo bar|Foo bar]]', output: '[[Foo bar]]' },
        { input: '[[ Foo |Foo]]', output: '[[Foo]]' },
        { input: '[[a_b|a b]]', output: '[[a b]]' },
        { input: '[[a b|a_b]]', output: '[[a_b]]' },
        { input: '[[foo|Foo]]', output: '[[Foo]]' },
        { input: '[[Foo|foo]]', output: '[[foo]]' },
        { input: '[[help:Foo|Help:Foo]]', output: '[[Help:Foo]]' },
        { input: '[[a  b|a b]]', output: '[[a b]]' },
        { input: '[[A&amp;B|A&B]]', output: '[[A&B]]' },
        { input: '[[A&#38;B|A&B]]', output: '[[A&B]]' },
        // `<ref>`、`<gallery>` 与模板参数内的内部链接仍正常化简。
        { input: '<ref>[[a|a]]</ref>', output: '<ref>[[a]]</ref>' },
        { input: '{{t|[[a|a]]}}', output: '{{t|[[a]]}}' },
    ],
});
