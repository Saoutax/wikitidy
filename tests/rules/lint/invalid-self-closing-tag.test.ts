import { describe, expect, it } from 'vitest';
import Parser, { type Config } from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { invalidSelfClosingTag } from '../../../src/rules/lint/invalid-self-closing-tag.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(invalidSelfClosingTag, {
    valid: [
        // 正常成对闭合保持原样。
        '<div></div>',
        '<div style="clear:both"></div>',
        '<span id="anchor">文本</span>',
        // HTML5 void 元素保持原样。
        '<br />',
        '<br/>',
        '<hr />',
        '<wbr />',
        '<meta itemprop="a" content="b" />',
        '<link itemprop="a" href="https://example.com" />',
        // 可省略闭合标签的灵活元素保持原样。
        '<li />',
        '<li/>',
        '<dt />',
        '<dd />',
        // 存在换行/分段占位歧义的 <p /> 保持原样。
        '<p />',
        '<p/>',
        '<p class="lead" />',
        '<P />',
        // 闭合兼自闭合标签由 lint/self-closing-end-tag 处理，此处保持原样。
        '</b/>',
        '</div/>',
        '</span/>',
        // 疑似闭合笔误：同行前面存在未闭合同名开始标签且当前无属性（含仅空白）时跳过。
        '<small>文本<small/>',
        '<span>文本<span/>',
        '<span>文本<span />',
        '<div>文本<div/>',
        '<span><span>嵌套<span/>',
        '<span>前段<span/>后段</span>',
        '<span\nclass="a">文本<span/>',
        '<span>文本<span\n/>',
        // 受保护扩展标签、普通扩展自闭合标签与 HTML 注释保持原样。
        '<nowiki><div style="clear:both" /></nowiki>',
        '<pre><div style="clear:both" /></pre>',
        '<syntaxhighlight lang="html"><span id="a" /></syntaxhighlight>',
        '<poem><div style="clear:both" /></poem>',
        '<math><span id="a" /></math>',
        '<!-- <div style="clear:both" /> -->',
        '<ref name="a" />',
        // 嵌入控制标签容器内部跳过（非嵌入模式下 <includeonly> 形成 include 容器）。
        '<includeonly><div style="clear:both" /></includeonly>',
        '<noinclude><span /></noinclude>',
        '<onlyinclude>{{t|<span />}}</onlyinclude>',
    ],
    invalid: [
        {
            input: '<noinclude><span /></noinclude><span />',
            output: '<noinclude><span /></noinclude><span></span>',
        },
        {
            input: '<div style="clear:both" />',
            output: '<div style="clear:both"></div>',
        },
        {
            input: '<span>前<span id="anchor" />后<span />',
            output: '<span>前<span id="anchor"></span>后<span />',
        },
        {
            input: '<span id="anchor" />',
            output: '<span id="anchor"></span>',
        },
        {
            input: '<div/>',
            output: '<div></div>',
        },
        {
            input: '<div />',
            output: '<div></div>',
        },
        {
            input: '<span/>',
            output: '<span></span>',
        },
        {
            input: '<td colspan="2" />',
            output: '<td colspan="2"></td>',
        },
        {
            input: '<b/>',
            output: '<b></b>',
        },
        {
            input: '<div id=a/>',
            output: '<div id=a></div>',
        },
        // 保留原开始标签大小写并使闭合标签一致。
        {
            input: '<SPAN class="x" />',
            output: '<SPAN class="x"></SPAN>',
        },
        {
            input: '<Div/>',
            output: '<Div></Div>',
        },
        // 仅剥离 /> 前尾随纯水平空白，保留换行、注释与模板参数。
        {
            input: '<div style="clear:both"   \t/>',
            output: '<div style="clear:both"></div>',
        },
        {
            input: '<div id="a" <!-- c --> />',
            output: '<div id="a" <!-- c -->></div>',
        },
        {
            input: '<div {{{1|}}} />',
            output: '<div {{{1|}}}></div>',
        },
        {
            input: '<div style="a"\n  />',
            output: '<div style="a"\n></div>',
        },
        // 前面同名标签已闭合、或跨行未闭合、或当前自闭合标签带属性时正常展开。
        {
            input: '<span>文本</span><span/>',
            output: '<span>文本</span><span></span>',
        },
        {
            input: '<div>\n<div/>',
            output: '<div>\n<div></div>',
        },
        {
            input: '<span class="a">文本<span id="b" />',
            output: '<span class="a">文本<span id="b"></span>',
        },
        {
            input: '<span/><span>文本<span/>',
            output: '<span></span><span>文本<span/>',
        },
        // 模板参数、表格单元格、普通扩展标签 <ref> 内部均支持展开。
        {
            input: '{{nowrap|<span/>}}',
            output: '{{nowrap|<span></span>}}',
        },
        {
            input: '{{nowrap|1=<span id="a" />}}',
            output: '{{nowrap|1=<span id="a"></span>}}',
        },
        {
            input: '<ref><span id="a" /></ref>',
            output: '<ref><span id="a"></span></ref>',
        },
        {
            input: '{|\n| <div style="clear:both" />\n|}',
            output: '{|\n| <div style="clear:both"></div>\n|}',
        },
    ],
});

describe('lint/invalid-self-closing-tag default safety and dynamic config', () => {
    const sample = '<div style="clear:both" />';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, {
            parserConfig: Parser.getConfig(),
            rules: { 'lint/invalid-self-closing-tag': 'on' },
        });
        expect(result.code).toBe('<div style="clear:both"></div>');
        expect(result.changed).toBe(true);
        expect(result.appliedRules).toEqual(['lint/invalid-self-closing-tag']);
    });

    it('skips include/onlyinclude containers in include-mode tidyAst', () => {
        for (const input of [
            '<noinclude><div style="clear:both" /></noinclude>',
            '<onlyinclude><span id="a" /></onlyinclude>',
            '<includeonly><span /></includeonly>',
        ]) {
            const root = Parser.parse(input, true);
            const result = tidyAst(root, {
                parserConfig: Parser.getConfig(),
                rules: { 'lint/invalid-self-closing-tag': 'on' },
            });
            expect(result.code).toBe(input);
            expect(result.changed).toBe(false);
            expect(result.appliedRules).toEqual([]);
        }
    });

    it('dynamically respects custom config.html classification in tidyAst', () => {
        const baseConfig = Parser.getConfig();
        const customConfig: Config = {
            ...baseConfig,
            html: [
                [...baseConfig.html[0], 'xnormal'],
                [...baseConfig.html[1], 'xflex'],
                [...baseConfig.html[2], 'xvoid'],
            ],
        };

        const input = '<xnormal id="1" /><xflex /><xvoid />';
        const root = Parser.parse(input, false, undefined, customConfig);
        const first = tidyAst(root, {
            parserConfig: customConfig,
            rules: { 'lint/invalid-self-closing-tag': 'on' },
        });
        expect(first.code).toBe('<xnormal id="1"></xnormal><xflex /><xvoid />');
        expect(first.changed).toBe(true);
        expect(first.appliedRules).toEqual(['lint/invalid-self-closing-tag']);

        const second = tidyAst(root, {
            parserConfig: customConfig,
            rules: { 'lint/invalid-self-closing-tag': 'on' },
        });
        expect(second.code).toBe('<xnormal id="1"></xnormal><xflex /><xvoid />');
        expect(second.changed).toBe(false);
        expect(second.appliedRules).toEqual([]);
    });
});
