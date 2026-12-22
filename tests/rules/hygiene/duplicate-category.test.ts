import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy } from '../../../src/index.js';
import { duplicateCategory } from '../../../src/rules/hygiene/duplicate-category.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(duplicateCategory, {
    valid: [
        // 不同分类或无重复分类。
        '[[Category:A]]',
        '[[Category:A]]\n[[Category:B]]',
        '正文\n\n[[Category:A]]\n[[Category:B]]\n',
        // 前导冒号为普通内链而非分类。
        '[[:Category:A]]\n[[:Category:A]]',
        '[[:Category:A]]\n[[Category:A]]',
        // 非空 sortKey 在前、无/空 sortKey 在后：后者覆盖前者为默认排序，保守跳过。
        '[[Category:A|X]]\n[[Category:A]]',
        '[[Category:A|X]]\n[[Category:A|]]',
        '[[Category:A| ]]\n[[Category:A]]',
        // 多个不同的非空 sortKey：保守跳过。
        '[[Category:A|X]]\n[[Category:A|Y]]',
        '[[Category:A| ]]\n[[Category:A|X]]',
        '[[Category:A]]\n[[Category:A|X]]\n[[Category:A|Y]]',
        '[[Category:A|X]]\n[[Category:A|X]]\n[[Category:A]]',
        // 动态目标或动态 sortKey：保守跳过。
        '[[Category:{{PAGENAME}}]]\n[[Category:{{PAGENAME}}]]',
        '[[Category:A|{{PAGENAME}}]]\n[[Category:A|{{PAGENAME}}]]',
        '[[Category:A]]\n[[Category:A|{{PAGENAME}}]]',
        '[[Category:A<!--c-->]]\n[[Category:A]]',
        '[[Category:A|X<!--c-->]]\n[[Category:A|X]]',
        // 带 fragment 的分类：保守跳过（留给 lint/useless-fragment 处理）。
        '[[Category:A#s]]\n[[Category:A]]',
        '[[Category:A#s]]\n[[Category:A#s]]',
        // 包含嵌入控制标签的页面整页跳过。
        '<noinclude>[[Category:A]]\n[[Category:A]]</noinclude>',
        '<includeonly>[[Category:A]]\n[[Category:A]]</includeonly>',
        '<onlyinclude>[[Category:A]]</onlyinclude>\n[[Category:A]]',
        '[[Category:A]]\n[[Category:A]]\n<noinclude>文档</noinclude>',
        // 受保护上下文与非顶层分类保持原样。
        '<nowiki>[[Category:A]]\n[[Category:A]]</nowiki>',
        '<pre>[[Category:A]]\n[[Category:A]]</pre>',
        '<syntaxhighlight>[[Category:A]]\n[[Category:A]]</syntaxhighlight>',
        '<poem>[[Category:A]]\n[[Category:A]]</poem>',
        '<math>[[Category:A]]</math>\n[[Category:A]]',
        '<!-- [[Category:A]] -->\n[[Category:A]]',
        '{{#if:{{{1|}}}|[[Category:A]]|[[Category:A]]}}',
        '{{模板|[[Category:A]]}}\n[[Category:A]]',
        // `<pre>` 预格式化行与行首块级语法/暴露非文本节点的受保护前缀不可移除。
        ' [[Category:A]]\n [[Category:A]]',
        '<!-- 注释 --> 代码 [[Category:A]]\n<!-- 注释 --> 代码 [[Category:A]]',
        '[[Category:A]]*item\n[[Category:A|X]]',
        '[[Category:A]]==标题==\n[[Category:A|X]]',
        '==标题==[[Category:A|X]]\n==另一个标题==[[Category:A|X]]',
        '前缀{[[Category:A]]{模板}}\n前缀{[[Category:A]]{另一模板}}',
        '<!-- c -->[[Category:A]] #item\n[[Category:A|X]]',
        '[[Category:A]] {{stub}}\n[[Category:A|X]]',
        '[[Category:A]] {{#if:1|x}}\n[[Category:A|X]]',
        '[[Category:A]] [[Foo]]\n[[Category:A|X]]',
        '[[Category:A]] <b>x</b>\n[[Category:A|X]]',
    ],
    invalid: [
        // 基础重复：保留最早出现的条目。
        {
            input: '[[Category:A]]\n[[Category:A]]',
            output: '[[Category:A]]',
        },
        {
            input: '[[Category:A]]\n[[Category:B]]\n[[Category:A]]\n[[Category:A]]',
            output: '[[Category:A]]\n[[Category:B]]',
        },
        // 命名空间大小写、下划线/空格、首字母大小写等价。
        {
            input: '[[Category:Foo_bar]]\n[[category:foo bar]]',
            output: '[[Category:Foo_bar]]',
        },
        {
            input: '[[Category: Foo  bar ]]\n[[Category:Foo_bar]]',
            output: '[[Category: Foo  bar ]]',
        },
        // 相同非空 sortKey（含空格置顶与 HTML 实体解码等价）。
        {
            input: '[[Category:A|X]]\n[[Category:A|X]]',
            output: '[[Category:A|X]]',
        },
        {
            input: '[[Category:A| ]]\n[[Category:A| ]]',
            output: '[[Category:A| ]]',
        },
        {
            input: '[[Category:A| ]]\n[[Category:A|&#32;]]',
            output: '[[Category:A| ]]',
        },
        // 无/空 sortKey 在前、非空 sortKey 在后：移除前者并保留首个带 sortKey 的条目。
        {
            input: '[[Category:A]]\n[[Category:A|X]]',
            output: '[[Category:A|X]]',
        },
        {
            input: '[[Category:A|]]\n[[Category:A|X]]\n[[Category:A|X]]',
            output: '[[Category:A|X]]',
        },
        {
            input: '[[Category:A]]\n[[Category:B]]\n[[Category:A|X]]',
            output: '[[Category:B]]\n[[Category:A|X]]',
        },
        // 均为空 sortKey（无管道符与空管道符等价）。
        {
            input: '[[Category:A]]\n[[Category:A|]]',
            output: '[[Category:A]]',
        },
        // 局部空行善后：中间孤立分类被移除后，前后空行收口为单个空行。
        {
            input: '正文1\n\n[[Category:A]]\n\n正文2\n\n[[Category:A|X]]',
            output: '正文1\n\n正文2\n\n[[Category:A|X]]',
        },
        // 局部空行善后：连续多行待移除分类被移除后收口拼接空行。
        {
            input: '正文1\n\n[[Category:A]]\n[[Category:B]]\n\n正文2\n[[Category:A|X]]\n[[Category:B|Y]]',
            output: '正文1\n\n正文2\n[[Category:A|X]]\n[[Category:B|Y]]',
        },
        // 局部空行善后：文首孤立分类被移除后收口前导空行。
        {
            input: '[[Category:A]]\n\n正文\n\n[[Category:A|X]]',
            output: '正文\n\n[[Category:A|X]]',
        },
        // 局部空行善后：文末孤立分类被移除后收口尾随孤立空行（无末尾换行）。
        {
            input: '正文\n\n[[Category:A]]\n\n[[Category:A]]',
            output: '正文\n\n[[Category:A]]',
        },
        // 局部空行善后：文末孤立分类被移除后收口尾随孤立空行（保留末尾换行）。
        {
            input: '正文\n\n[[Category:A]]\n\n[[Category:A]]\n',
            output: '正文\n\n[[Category:A]]\n',
        },
        // 局部善后不越界：不改动文档其他位置原有的连续空行或文末空行。
        {
            input: '正文1\n\n\n正文2\n\n[[Category:A]]\n[[Category:A]]\n\n',
            output: '正文1\n\n\n正文2\n\n[[Category:A]]\n',
        },
        {
            input: '[[Category:A]]\n[[Category:A]]\n正文1\n\n\n正文2\n\n',
            output: '[[Category:A]]\n正文1\n\n\n正文2\n\n',
        },
        // 紧邻标题后的重复分类被移除且原文档带末尾换行时，不重复追加换行。
        {
            input: '[[Category:A]]\n== 标题 ==\n[[Category:A]]\n',
            output: '[[Category:A]]\n== 标题 ==\n',
        },
        // 混合行空白清理：同行多个分类。
        {
            input: '[[Category:A]] [[Category:A]]',
            output: '[[Category:A]]',
        },
        {
            input: '[[Category:A]][[Category:A]]',
            output: '[[Category:A]]',
        },
        // 混合行空白清理：正文混排（两侧空格合并、行首剥离空格防 <pre>、行尾剥离空格）。
        {
            input: '[[Category:A]]\n前 [[Category:A]] 后',
            output: '[[Category:A]]\n前 后',
        },
        {
            input: '[[Category:A]]\n[[Category:A]] 正文',
            output: '[[Category:A]]\n正文',
        },
        {
            input: '[[Category:A]]\n<!-- c -->[[Category:A]] 正文',
            output: '[[Category:A]]\n<!-- c -->正文',
        },
        {
            input: '[[Category:A]]\n正文 [[Category:A]]',
            output: '[[Category:A]]\n正文',
        },
        // 同行所有分类均为待移除项时，整行按纯待移除行移除。
        {
            input: '[[Category:A]]\n[[Category:B]]\n[[Category:A]] [[Category:B]]\n正文',
            output: '[[Category:A]]\n[[Category:B]]\n正文',
        },
        // 受保护前缀中的分类作为保留项，移除后续可移除的等价副本。
        {
            input: '[[Category:A]]*item\n[[Category:A]]',
            output: '[[Category:A]]*item',
        },
        {
            input: ' [[Category:A]]\n[[Category:A]]',
            output: ' [[Category:A]]',
        },
    ],
});

describe('hygiene/duplicate-category site config', () => {
    it('respects Parser.config.capitalLinks = false', () => {
        const previousConfig = Parser.config;
        Parser.config = { ...Parser.getConfig(), capitalLinks: false };
        try {
            const input = '[[Category:foo]]\n[[Category:Foo]]';
            const result = tidy(input, {
                categories: { style: 'off', lint: 'off', hygiene: 'off' },
                rules: { 'hygiene/duplicate-category': 'on' },
            });
            expect(result.code).toBe(input);
            expect(result.changed).toBe(false);
            expect(result.appliedRules).toEqual([]);
        } finally {
            Parser.config = previousConfig;
        }
    });
});
