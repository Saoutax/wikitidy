import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { misplacedSelfClosingTag } from '../../../src/rules/lint/misplaced-self-closing-tag.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(misplacedSelfClosingTag, {
    valid: [
        // 正常成对闭合保持原样。
        '<small>第一百六四号（新闻报道）</small>',
        // 孤立自闭合标签缺乏前导开始标签，保持原样。
        '<small/>',
        '<b/>',
        // 合法自闭合空元素保持原样。
        '<br/>',
        '<hr/>',
        // 布局或容器标签（可能被用作空占位符）保持原样。
        '<div>文本<div/>',
        '<span>文本<span/>',
        // 带属性的自闭合标签不视为闭合笔误。
        '<small>文本<small class="note"/>',
        // 不跨换行符配对。
        '<small>第一行\n第二行<small/>',
        // 同名开始标签存在多层未闭合嵌套时跳过。
        '<small><small>嵌套<small/>',
        // 同一行后续已有同名闭合标签时跳过。
        '<small>前段<small/>后段</small>',
        // 不跨 AST 容器节点配对。
        '{{nowrap|<small>左}} 右<small/>',
        // 受保护上下文保持原样。
        '<nowiki><small>文本<small/></nowiki>',
        '<pre><small>文本<small/></pre>',
        '<syntaxhighlight lang="html"><small>文本<small/></syntaxhighlight>',
        '<poem><small>文本<small/></poem>',
        '<math><small>文本<small/></math>',
        '<!-- <small>文本<small/> -->',
        // 嵌入控制标签容器内部跳过（非嵌入模式下 `<includeonly>` 形成 `include` 容器）。
        '<includeonly><small>文本<small/></includeonly>',
        '<noinclude><small>文本<small/></noinclude>',
        '<onlyinclude>{{t|<small>文本<small/>}}</onlyinclude>',
        '<small><noinclude>文本</noinclude><small/>',
    ],
    invalid: [
        {
            input: '<noinclude><small>文本<small/></noinclude><small>正文<small/>',
            output: '<noinclude><small>文本<small/></noinclude><small>正文</small>',
        },
        {
            input: '《广州民国日报》<br/><small>第一百六四号（新闻报道）<small/>',
            output: '《广州民国日报》<br/><small>第一百六四号（新闻报道）</small>',
        },
        {
            input: '<b>粗体<b/>',
            output: '<b>粗体</b>',
        },
        {
            input: '<i>斜体<i/>',
            output: '<i>斜体</i>',
        },
        {
            input: '<code class="inline">foo<code/>',
            output: '<code class="inline">foo</code>',
        },
        {
            input: '<SMALL>大写标签<SMALL/>',
            output: '<SMALL>大写标签</SMALL>',
        },
        {
            input: '{{nowrap|<small>文本<small/>}}',
            output: '{{nowrap|<small>文本</small>}}',
        },
        {
            input: '<b>一<b/>与<i>二<i/>',
            output: '<b>一</b>与<i>二</i>',
        },
        {
            input: '<small>第一行未闭合\n<b>第二行<b/>',
            output: '<small>第一行未闭合\n<b>第二行</b>',
        },
        // 无属性但带空格的自闭合笔误同样修正并清理多余空白。
        {
            input: '<small>文本<small />',
            output: '<small>文本</small>',
        },
        {
            input: '<B>粗体<B  />',
            output: '<B>粗体</B>',
        },
    ],
});

describe('lint/misplaced-self-closing-tag default safety', () => {
    const sample = '<small>文本<small/>';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, {
            rules: { 'lint/misplaced-self-closing-tag': 'on' },
        });
        expect(result.code).toBe('<small>文本</small>');
        expect(result.changed).toBe(true);
    });

    it('skips include/onlyinclude containers in include-mode tidyAst', () => {
        for (const input of [
            '<noinclude><small>文本<small/></noinclude>',
            '<onlyinclude><small>文本<small/></onlyinclude>',
            '<includeonly><small>文本<small/></includeonly>',
        ]) {
            const root = Parser.parse(input, true);
            const result = tidyAst(root, {
                rules: { 'lint/misplaced-self-closing-tag': 'on' },
            });
            expect(result.code).toBe(input);
            expect(result.changed).toBe(false);
            expect(result.appliedRules).toEqual([]);
        }
    });
});
