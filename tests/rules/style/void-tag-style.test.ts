import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { voidTagStyle } from '../../../src/rules/style/void-tag-style.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(voidTagStyle, {
    valid: [
        // 默认（`html5`）模式下已规范的空元素写法。
        '甲<br>乙',
        '甲<hr>乙',
        '甲<wbr>乙',
        // `xhtml` 模式下已规范的空元素写法。
        { input: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<hr />乙', options: { style: 'xhtml' } },
        { input: '甲<wbr />乙', options: { style: 'xhtml' } },
        // 带属性的标签一律跳过（无论 `html5` 还是 `xhtml`）。
        '<br class="clear" />',
        '<br clear="all">',
        '<hr style="width:50%"/>',
        '<wbr id="break-point" />',
        { input: '<br class="clear">', options: { style: 'xhtml' } },
        { input: '<hr style="width:50%"/>', options: { style: 'xhtml' } },
        // 标签内含注释或模板/参数时跳过。
        '<br <!-- comment --> />',
        '<br {{{1|}}} />',
        '<br {{tpl}} />',
        { input: '<br <!-- comment -->>', options: { style: 'xhtml' } },
        // 闭合写法不属于样式规范范畴，一律跳过。
        '</br>',
        '</br/>',
        '</hr>',
        '</wbr>',
        { input: '</br>', options: { style: 'xhtml' } },
        // 非空元素不受影响。
        '<div>内容</div>',
        '<span/>',
        // 受保护上下文内部保持原样。
        '<nowiki><br /><hr/><wbr /></nowiki>',
        '<pre><br /></pre>',
        '<syntaxhighlight lang="html"><br /></syntaxhighlight>',
        '<poem>\n第一行<br />第二行\n</poem>',
        '<math><br /></math>',
        '<!-- <br /><hr/><wbr /> -->',
        { input: '<nowiki><br></nowiki>', options: { style: 'xhtml' } },
        { input: '<poem>甲<br>乙</poem>', options: { style: 'xhtml' } },
        { input: '<!-- <br> -->', options: { style: 'xhtml' } },
    ],
    invalid: [
        // 默认（`html5`）模式：规范化斜杠、多余空白、换行与大小写。
        { input: '甲<br/>乙', output: '甲<br>乙' },
        { input: '甲<br />乙', output: '甲<br>乙' },
        { input: '甲<br  />乙', output: '甲<br>乙' },
        { input: '甲<br >乙', output: '甲<br>乙' },
        { input: '甲<br\n/>乙', output: '甲<br>乙' },
        { input: '甲<BR />乙', output: '甲<br>乙' },
        { input: '甲<Br>乙', output: '甲<br>乙' },
        { input: '<hr/>', output: '<hr>' },
        { input: '<HR />', output: '<hr>' },
        { input: '<wbr />', output: '<wbr>' },
        { input: '<Wbr/>', output: '<wbr>' },
        // 显式指定 `html5` 模式。
        {
            input: '甲<br />乙<hr/>丙<wbr  />丁',
            output: '甲<br>乙<hr>丙<wbr>丁',
            options: { style: 'html5' },
        },
        // `xhtml` 模式：规范化为 `<tag />` 与小写。
        { input: '甲<br>乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<br/>乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<br  />乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<br >乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<br\n/>乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<BR>乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '甲<BR />乙', output: '甲<br />乙', options: { style: 'xhtml' } },
        { input: '<hr>', output: '<hr />', options: { style: 'xhtml' } },
        { input: '<Hr/>', output: '<hr />', options: { style: 'xhtml' } },
        { input: '<wbr>', output: '<wbr />', options: { style: 'xhtml' } },
        { input: '<WBR/>', output: '<wbr />', options: { style: 'xhtml' } },
        // 模板参数与表格单元格内部同样生效。
        { input: '{{示例|第一行<br />第二行}}', output: '{{示例|第一行<br>第二行}}' },
        {
            input: '{|\n| 甲<br>乙\n|}',
            output: '{|\n| 甲<br />乙\n|}',
            options: { style: 'xhtml' },
        },
        // 混合场景：仅改写无属性非闭合目标，保留带属性与闭合写法。
        {
            input: '甲<br />乙<br class="a" />丙</br>丁<hr/>',
            output: '甲<br>乙<br class="a" />丙</br>丁<hr>',
        },
    ],
});

describe('style/void-tag-style 额外行为', () => {
    it('保留站点配置中不属于空元素的同名 HTML 标签', () => {
        const base = Parser.getConfig();
        const parserConfig = Parser.getConfig({
            ...base,
            html: [
                base.html[0],
                [...base.html[1], 'wbr'],
                base.html[2].filter(tag => tag !== 'wbr'),
            ],
        });
        const root = Parser.parse('<WBR />文本', false, undefined, parserConfig);
        expect(root.firstChild?.type).toBe('html');
        expect(tidyAst(root, { parserConfig, rules: { 'style/void-tag-style': 'on' } })).toEqual({
            code: '<WBR />文本',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('零配置下默认关闭，不会改写空元素', () => {
        const result = tidy('甲<br />乙<hr/>丙');
        expect(result.code).toBe('甲<br />乙<hr/>丙');
        expect(result.changed).toBe(false);
        expect(result.appliedRules).toEqual([]);
    });

    it('传入非法 style 选项时抛出 TypeError', () => {
        expect(() =>
            tidy('<br />', {
                rules: {
                    'style/void-tag-style': ['on', { style: 'invalid' as never }],
                },
            }),
        ).toThrow(TypeError);
    });

    it('支持通过 tidyAst 原地改写（html5 与 xhtml）', () => {
        const html5Root = Parser.parse('甲<BR />乙');
        const html5Result = tidyAst(html5Root, {
            parserConfig: Parser.getConfig(),
            rules: { 'style/void-tag-style': 'on' },
        });
        expect(html5Result.code).toBe('甲<br>乙');
        expect(html5Result.changed).toBe(true);
        expect(html5Result.appliedRules).toEqual(['style/void-tag-style']);

        const xhtmlRoot = Parser.parse('甲<br>乙');
        const xhtmlResult = tidyAst(xhtmlRoot, {
            parserConfig: Parser.getConfig(),
            rules: { 'style/void-tag-style': ['on', { style: 'xhtml' }] },
        });
        expect(xhtmlResult.code).toBe('甲<br />乙');
        expect(xhtmlResult.changed).toBe(true);
        expect(xhtmlResult.appliedRules).toEqual(['style/void-tag-style']);
    });
});
