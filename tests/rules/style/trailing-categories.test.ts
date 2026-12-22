import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { trailingCategories } from '../../../src/rules/style/trailing-categories.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(trailingCategories, {
    valid: [
        // 无分类与跨语言链接的普通文档
        '正文内容\n\n第二段',
        // 已符合默认格式（multiline, blankLines: 1）
        '正文内容\n\n[[Category:A]]\n[[Category:B]]',
        '正文内容\n\n[[Category:A]]\n[[Category:B]]\n',
        // 纯分类文档已符合格式
        '[[Category:A]]\n[[Category:B]]',
        // inline 模式下单行紧贴已符合格式
        {
            input: '正文内容\n\n[[Category:A]][[Category:B]]',
            options: { categoryStyle: 'inline' },
        },
        // inline + langlinks：分类单行紧贴，跨语言链接仍每行一条
        {
            input: '正文内容\n\n[[Category:A]][[Category:B]]\n\n[[en:Foo]]\n[[ja:Bar]]',
            options: { categoryStyle: 'inline', langlinkPrefixes: ['en', 'ja'] },
        },
        // blankLines: 0 已符合格式
        {
            input: '正文内容\n[[Category:A]]\n[[en:Foo]]',
            options: { blankLines: 0, langlinkPrefixes: ['en'] },
        },
        // 未配置 langlinkPrefixes 时，不移动 [[en:Foo]]
        '[[en:Foo]]\n正文内容',
        // 配置了 langlinkPrefixes 后，仍不移动前导冒号可见内链、未配置前缀、或带管道符显示文本的链接
        {
            input: '[[:en:Foo]]\n正文内容',
            options: { langlinkPrefixes: ['en'] },
        },
        {
            input: '[[w:Foo]]\n[[ja:Bar]]\n正文内容',
            options: { langlinkPrefixes: ['en'] },
        },
        {
            input: '[[en:Foo|英文页]]\n正文内容',
            options: { langlinkPrefixes: ['en'] },
        },
        {
            input: '[[en:]]\n正文内容',
            options: { langlinkPrefixes: ['en'] },
        },
        // DEFAULTSORT 保持原位不动
        '{{DEFAULTSORT:Foo}}\n正文内容',
        // 包含 <noinclude> / <includeonly> / <onlyinclude> 的模板页整页跳过
        '模板内容[[Category:嵌入分类]]<noinclude>\n{{Documentation}}\n[[Category:模板分类]]\n</noinclude>',
        '[[Category:顶部分类]]\n正文<includeonly>[[Category:仅嵌入]]</includeonly>',
        '[[Category:顶部分类]]\n<onlyinclude>模板正文</onlyinclude>',
        // 受保护上下文与非顶层容器内的分类与跨语言链接均不移动
        '<nowiki>[[Category:A]]</nowiki>\n正文',
        '<pre>[[Category:A]]</pre>\n正文',
        '<syntaxhighlight>[[Category:A]]</syntaxhighlight>\n正文',
        '<poem>[[Category:A]]</poem>\n正文',
        '<math>[[Category:A]]</math>\n正文',
        '<!-- [[Category:A]] -->\n正文',
        '{{模板|[[Category:A]]}}\n正文',
        '{|\n| [[Category:A]]\n|}\n正文',
        {
            input: '<nowiki>[[en:Foo]]</nowiki>\n正文',
            options: { langlinkPrefixes: ['en'] },
        },
        // 行首空格触发的 <pre> 预格式化行跳过不移动
        ' [[Category:A]]\n正文',
        '<!-- 注释 --> 代码 [[Category:A]]\n正文',
        '[[Category:A|先]]\n [[Category:A|后]]\n正文',
        '[[Category:A]]\n<!-- 未闭合',
        '[[Category:A]]\n== 标题 == <!-- 未闭合\n',
        '[[Category:A]]\n{|\n| 未闭合\n',
        {
            input: '[[en:First]]\n [[en:Last]]\n正文',
            options: { langlinkPrefixes: ['en'] },
        },
        {
            input: ' [[en:Foo]]\n正文',
            options: { langlinkPrefixes: ['en'] },
        },
        // 混合行首移走分类后若会露出 MediaWiki 行首块级语法，保留行首分类不动
        '[[Category:A]]*item',
        '[[Category:A]] *item',
        '[[Category:A]]#item',
        '[[Category:A]];term:def',
        '[[Category:A]]:indent',
        '[[Category:A]]==标题==',
        '==标题==[[Category:A]]',
        '<!--前缀-->==标题==<!--末尾-->[[Category:A]]',
        '前缀{[[Category:A]]{模板}}',
        'https://example.com[[Category:A]]suffix',
        'RF[[Category:A]]C 123',
        '[[Category:A]]----',
        '[[Category:A]]{|\n| a\n|}',
        '<!-- 注释 -->[[Category:A]]*item',
        '[[Category:A]][[Category:B]]*item',
        // 混合行首移走分类后若会露出非文本节点（模板、魔术字、链接、HTML 标签等），同样保留行首分类不动
        '[[Category:A]] {{stub}}',
        '[[Category:A]] {{#if:1|x}}',
        '[[Category:A]] [[Foo]]',
        '[[Category:A]] <b>x</b>',
        '<!-- 注释 -->[[Category:A]] {{stub}}',
    ],
    invalid: [
        {
            input: '[[Category:A]]\n 预格式化\n \n',
            output: ' 预格式化\n \n\n[[Category:A]]\n',
        },
        {
            input: '[[Category:A|先]]\n [[Category:A|后]]\n[[Category:B]]\n正文',
            output: '[[Category:A|先]]\n [[Category:A|后]]\n正文\n\n[[Category:B]]',
        },
        {
            input: '[[Category:A]]\n<!-- 已闭合 -->',
            output: '<!-- 已闭合 -->\n\n[[Category:A]]',
        },
        // 分类位于开头、中间、末尾
        {
            input: '[[Category:A]]\n正文内容',
            output: '正文内容\n\n[[Category:A]]',
        },
        {
            input: '[[Category:A]]\n\n正文内容',
            output: '正文内容\n\n[[Category:A]]',
        },
        {
            input: '第一段\n[[Category:A]]\n第二段',
            output: '第一段\n第二段\n\n[[Category:A]]',
        },
        {
            input: '第一段\n\n[[Category:A]]\n\n第二段',
            output: '第一段\n\n第二段\n\n[[Category:A]]',
        },
        // 保留原有相对顺序、本地化分类名与排序键
        {
            input: '[[分类:第一|1]]\n正文\n[[Category:Second|2]]\n结尾',
            output: '正文\n结尾\n\n[[分类:第一|1]]\n[[Category:Second|2]]',
        },
        // 已在末尾但写在同一行或间距不规范，默认 multiline 规范化为每行一条
        {
            input: '正文内容\n[[Category:A]][[Category:B]]',
            output: '正文内容\n\n[[Category:A]]\n[[Category:B]]',
        },
        {
            input: '正文内容\n\n\n[[Category:A]] [[Category:B]]',
            output: '正文内容\n\n[[Category:A]]\n[[Category:B]]',
        },
        // categoryStyle: 'inline' 规范化为单行紧贴
        {
            input: '[[Category:A]]\n正文内容\n[[Category:B]]',
            output: '正文内容\n\n[[Category:A]][[Category:B]]',
            options: { categoryStyle: 'inline' },
        },
        {
            input: '正文内容\n\n[[Category:A]]\n[[Category:B]]',
            output: '正文内容\n\n[[Category:A]][[Category:B]]',
            options: { categoryStyle: 'inline' },
        },
        // 跨语言链接始终置于分类之后，且始终每行一条（大小写不敏感匹配前缀）
        {
            input: '[[EN:Foo]]\n正文\n[[Category:A]]\n[[ja:Bar]]\n[[Category:B]]',
            output: '正文\n\n[[Category:A]]\n[[Category:B]]\n\n[[EN:Foo]]\n[[ja:Bar]]',
            options: { langlinkPrefixes: ['en', 'ja'] },
        },
        {
            input: '正文\n\n[[en:Foo]][[ja:Bar]]\n[[Category:A]]\n[[Category:B]]',
            output: '正文\n\n[[Category:A]][[Category:B]]\n\n[[en:Foo]]\n[[ja:Bar]]',
            options: { categoryStyle: 'inline', langlinkPrefixes: ['en', 'ja'] },
        },
        // 仅有跨语言链接无分类
        {
            input: '[[en:Foo]]\n正文\n[[ja:Bar]]',
            output: '正文\n\n[[en:Foo]]\n[[ja:Bar]]',
            options: { langlinkPrefixes: ['en', 'ja'] },
        },
        // 纯分类与跨语言链接文档（无正文，开头不加空行）
        {
            input: '[[en:Foo]]\n[[Category:A]] [[Category:B]]',
            output: '[[Category:A]]\n[[Category:B]]\n\n[[en:Foo]]',
            options: { langlinkPrefixes: ['en'] },
        },
        // 自定义 blankLines: 0
        {
            input: '[[en:Foo]]\n正文\n[[Category:A]]',
            output: '正文\n[[Category:A]]\n[[en:Foo]]',
            options: { blankLines: 0, langlinkPrefixes: ['en'] },
        },
        // 保留原文档末尾尾随换行习惯
        {
            input: '[[Category:A]]\n正文\n',
            output: '正文\n\n[[Category:A]]\n',
        },
        // 混合行：行首分类后接空格时剥离新露出的行首空格，避免触发 <pre>
        {
            input: '[[Category:A]] 正文内容',
            output: '正文内容\n\n[[Category:A]]',
        },
        // 混合行：行中分类两侧有空格时合并为单个空格
        {
            input: 'foo [[Category:A]] bar',
            output: 'foo bar\n\n[[Category:A]]',
        },
        // 混合行：行尾分类前有空格时清理行尾空格
        {
            input: '正文内容 [[Category:A]]',
            output: '正文内容\n\n[[Category:A]]',
        },
        // 混合行：同行存在模板或 HTML 注释时予以保留
        {
            input: '{{Stub}} [[Category:A]]',
            output: '{{Stub}}\n\n[[Category:A]]',
        },
        {
            input: '[[Category:A]] <!-- 注释 -->',
            output: '<!-- 注释 -->\n\n[[Category:A]]',
        },
        {
            input: '<!-- 注释 -->[[Category:A]] 正文',
            output: '<!-- 注释 -->正文\n\n[[Category:A]]',
        },
        {
            input: '[[Category:A]]*item [[Category:B]]',
            output: '[[Category:A]]*item\n\n[[Category:B]]',
        },
        // 紧接标题之后（验证 heading-trail 自带换行时不产生多余空行）
        {
            input: '== 标题 ==\n\n[[Category:A]]\n正文',
            output: '== 标题 ==\n\n正文\n\n[[Category:A]]',
        },
        {
            input: '== 标题 ==\n[[Category:A]]',
            output: '== 标题 ==\n\n[[Category:A]]',
        },
        // DEFAULTSORT 保持原位不动，分类整理到其后
        {
            input: '[[Category:B]]\n正文\n\n{{DEFAULTSORT:Foo}}\n[[Category:A]]',
            output: '正文\n\n{{DEFAULTSORT:Foo}}\n\n[[Category:B]]\n[[Category:A]]',
        },
        // 重定向页末尾分类整理
        {
            input: '#REDIRECT [[目标页]]\n[[Category:重定向分类]]',
            output: '#REDIRECT [[目标页]]\n\n[[Category:重定向分类]]',
        },
    ],
});

describe('style/trailing-categories options validation', () => {
    it('rejects invalid categoryStyle, langlinkPrefixes, and blankLines options', () => {
        expect(() =>
            tidy('正文\n[[Category:A]]', {
                rules: {
                    'style/trailing-categories': ['on', { categoryStyle: 'compact' as 'inline' }],
                },
            }),
        ).toThrow(TypeError);

        expect(() =>
            tidy('正文\n[[Category:A]]', {
                rules: {
                    'style/trailing-categories': [
                        'on',
                        { langlinkPrefixes: 'en' as unknown as string[] },
                    ],
                },
            }),
        ).toThrow(TypeError);

        expect(() =>
            tidy('正文\n[[Category:A]]', {
                rules: {
                    'style/trailing-categories': ['on', { langlinkPrefixes: [''] }],
                },
            }),
        ).toThrow(TypeError);

        expect(() =>
            tidy('正文\n[[Category:A]]', {
                rules: {
                    'style/trailing-categories': ['on', { langlinkPrefixes: ['en:'] }],
                },
            }),
        ).toThrow(TypeError);

        expect(() =>
            tidy('正文\n[[Category:A]]', {
                rules: {
                    'style/trailing-categories': ['on', { blankLines: 2 as 1 }],
                },
            }),
        ).toThrow(TypeError);
    });
});

describe('style/trailing-categories default policy and tidyAst', () => {
    const sample = '[[Category:A]]\n正文';

    it('is disabled by default even when style category is enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { style: 'on' } }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override and works in tidyAst', () => {
        const result = tidy(sample, { rules: { 'style/trailing-categories': 'on' } });
        expect(result.code).toBe('正文\n\n[[Category:A]]');
        expect(result.changed).toBe(true);

        const root = Parser.parse(sample);
        const astResult = tidyAst(root, { rules: { 'style/trailing-categories': 'on' } });
        expect(astResult.code).toBe('正文\n\n[[Category:A]]');
        expect(astResult.changed).toBe(true);
        expect(astResult.appliedRules).toEqual(['style/trailing-categories']);

        const secondAst = tidyAst(root, { rules: { 'style/trailing-categories': 'on' } });
        expect(secondAst.code).toBe('正文\n\n[[Category:A]]');
        expect(secondAst.changed).toBe(false);
        expect(secondAst.appliedRules).toEqual([]);
    });
});
