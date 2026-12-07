import { runRuleTests } from '../../helpers/rule-tester.js';
import { trailingWhitespace } from '../../../src/rules/style/trailing-whitespace.js';

runRuleTests(trailingWhitespace, {
    valid: [
        '',
        '普通段落',
        '第一行\n第二行\n',
        // 以 ASCII 空格开头的行（潜在缩进 `<pre>` 块）保留行尾空格。
        ' 缩进预格式化行  \n',
        ' 缩进<!-- comment -->  \n',
        // 缩进 pre 块的空白延续行：pre 打开后仅含空格的行会继续 pre，清空会拆成两个 pre。
        '正文\n  x\n  \n  y\n',
        // EOF 前以空格开头的空白行同样整行保留（潜在 pre 延续行）。
        '第一行\n   ',
        // 不换行空格（\u00A0）与全角空格（\u3000）在 MediaWiki 中不会被折叠，须保留。
        '保留不换行空格\u00A0\n',
        '保留全角空格\u3000\n',
        // 受保护标签内部保持原样。
        '<nowiki>行尾空格  \n   \n</nowiki>',
        '<pre>代码行  \n\t\n</pre>',
        '<syntaxhighlight lang="ts">const a = 1;  \n</syntaxhighlight>',
        '<poem>第一句  \n第二句  \n</poem>',
        '<math>x + y  \n</math>',
        // HTML 注释内部及注释前的行内空格保持原样。
        '<!-- 注释行尾  \n   \n-->',
        '正文  <!-- 行内注释 -->\n',
        // 模板调用、解析器函数与标签属性内部保持原样。
        '{{tpl|a=1  \n|b=2  \n}}',
        '{{#if:1|分支文本  \n}}',
        '<div class="box"  \n  data-id="1"  \n>内容</div>',
    ],
    invalid: [
        // 普通行尾空格与制表符。
        { input: '第一行  \n第二行\t \n', output: '第一行\n第二行\n' },
        // 文档末尾（无尾随换行符）的行尾空格。
        { input: '文档末尾  ', output: '文档末尾' },
        // 以空格开头的空白行整行保留，以制表符开头的空白行清空。
        { input: '第一行\n   \n\t \n第二行', output: '第一行\n   \n\n第二行' },
        // 标题、列表与表格单元格行尾。
        { input: '== 标题 ==  \n', output: '== 标题 ==\n' },
        { input: '* 列表项  \n# 编号项\t\n', output: '* 列表项\n# 编号项\n' },
        { input: '{|\n| 单元格  \n|}\n', output: '{|\n| 单元格\n|}\n' },
        // 受保护节点外部的行尾空格正常移除，内部保持不变。
        { input: '<nowiki>保留  </nowiki>  \n', output: '<nowiki>保留  </nowiki>\n' },
        { input: '正文<!-- 注释  -->  \n', output: '正文<!-- 注释  -->\n' },
        { input: '<!-- 多行\n注释-->  \n', output: '<!-- 多行\n注释-->\n' },
        { input: '{{tpl|x  \n|y}}  \n', output: '{{tpl|x  \n|y}}\n' },
        // 行尾混有受保护 Unicode 空白时，仅移除其后的 ASCII 空格与制表符。
        { input: '正文\u3000  \n', output: '正文\u3000\n' },
        { input: '正文\u00A0\t \n', output: '正文\u00A0\n' },
    ],
});
