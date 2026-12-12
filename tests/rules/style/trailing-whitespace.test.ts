import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidyAst } from '../../../src/index.js';
import { trailingWhitespace } from '../../../src/rules/style/trailing-whitespace.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

const longLine = `行首${' \t'.repeat(32_768)}行末`;

runRuleTests(trailingWhitespace, {
    valid: [
        '',
        '普通段落',
        longLine,
        '第一行\n第二行\n',
        // 以 ASCII 空格开头的行（潜在缩进 `<pre>` 块）保留行尾空格。
        ' 缩进预格式化行  \n',
        ' 缩进<!-- comment -->  \n',
        '<!-- 注释 --><!-- 注释 --> 缩进  \n',
        ' 缩进<!-- 多行\n注释 -->结束  \n',
        ' 第一行\n<!-- 注释 -->  \n 第二行\n',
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
        { input: `${longLine}\t \n`, output: `${longLine}\n` },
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
        { input: '正文<!-- 多行\n注释 --> 内容  \n', output: '正文<!-- 多行\n注释 --> 内容\n' },
        { input: '<!-- 多行\n注释-->  \n', output: '<!-- 多行\n注释-->\n' },
        { input: '{{tpl|x  \n|y}}  \n', output: '{{tpl|x  \n|y}}\n' },
        // 行尾混有受保护 Unicode 空白时，仅移除其后的 ASCII 空格与制表符。
        { input: '正文\u3000  \n', output: '正文\u3000\n' },
        { input: '正文\u00A0\t \n', output: '正文\u00A0\n' },
    ],
});

describe('style/trailing-whitespace offset consistency', () => {
    it('matches getAbsoluteIndex() across complex syntax and sub-token tidyAst', () => {
        const sample = [
            '== 标题 1 ==  ',
            '段落含 [[Link|显示]]、[https://example.com 文本] 与 -{H|zh-hans:简;zh-hant:繁}-  ',
            '* 列表项  ',
            '; 术语 : 定义 <b>粗体</b>  ',
            '{| class="wikitable"',
            '|+ 表格标题  ',
            '! 表头1 !! 表头2  ',
            '|-',
            '| 单元格1 || 单元格2  ',
            '|}',
            '{{tpl|a=1  \n|b=2  }}  ',
            '<nowiki>保留  </nowiki>  ',
            '<poem>保留  \n保留  </poem>  ',
            '代理对：𝄞🎵  ',
        ].join('\n');

        const root = Parser.parse(sample);
        const jsonRoot = root.json();
        const base = root.getAbsoluteIndex();
        const [jsonBase] = jsonRoot.range;
        const jsonOffsets: number[] = [];
        const absoluteOffsets: number[] = [];
        const stack: Array<
            readonly [typeof root | (typeof root.childNodes)[number], typeof jsonRoot]
        > = [[root, jsonRoot]];

        for (let pair = stack.pop(); pair !== undefined; pair = stack.pop()) {
            const [node, jsonNode] = pair;
            if (node.type === 'text') {
                jsonOffsets.push(jsonNode.range[0] - jsonBase);
                absoluteOffsets.push(node.getAbsoluteIndex() - base);
                continue;
            }
            const jsonChildren = jsonNode.childNodes ?? [];
            expect(jsonChildren).toHaveLength(node.childNodes.length);
            for (let i = node.childNodes.length - 1; i >= 0; i--) {
                const child = node.childNodes[i];
                const jsonChild = jsonChildren[i];
                if (child !== undefined && jsonChild !== undefined) {
                    stack.push([child, jsonChild]);
                }
            }
        }
        expect(jsonOffsets).toEqual(absoluteOffsets);
        expect(jsonOffsets.length).toBeGreaterThan(0);

        const expected = [
            '== 标题 1 ==',
            '段落含 [[Link|显示]]、[https://example.com 文本] 与 -{H|zh-hans:简;zh-hant:繁}-',
            '* 列表项',
            '; 术语 : 定义 <b>粗体</b>',
            '{| class="wikitable"',
            '|+ 表格标题',
            '! 表头1 !! 表头2',
            '|-',
            '| 单元格1 || 单元格2',
            '|}',
            '{{tpl|a=1  \n|b=2  }}',
            '<nowiki>保留  </nowiki>',
            '<poem>保留  \n保留  </poem>',
            '代理对：𝄞🎵',
        ].join('\n');

        const result = tidyAst(root, {
            categories: { style: 'off' },
            rules: { 'style/trailing-whitespace': 'on' },
        });
        expect(result.code).toBe(expected);
        expect(result.changed).toBe(true);
        expect(result.appliedRules).toEqual(['style/trailing-whitespace']);

        // 校验对非根子 Token 执行 tidyAst 时的相对偏移计算同样准确。
        const parentRoot = Parser.parse('前缀\n== 子标题 ==  \n后缀');
        const headingToken = parentRoot.childNodes.find(
            (c) => c.type !== 'text' && c.is('heading'),
        );
        if (headingToken === undefined || headingToken.type === 'text') {
            throw new Error('Expected heading token in parentRoot');
        }
        const subResult = tidyAst(headingToken, {
            categories: { style: 'off' },
            rules: { 'style/trailing-whitespace': 'on' },
        });
        expect(subResult.code).toBe('== 子标题 ==');
        expect(subResult.changed).toBe(true);
    });
});
