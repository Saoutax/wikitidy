import { describe, expect, it } from 'vitest';
import Parser, { type Config } from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { redirectSyntax } from '../../../src/rules/style/redirect-syntax.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(redirectSyntax, {
    valid: [
        // 已规范的标准写法。
        '#REDIRECT [[目标页面]]',
        '#REDIRECT [[Target]]',
        '#REDIRECT [[Target#Section]]',
        '#REDIRECT [[目标页面|显示文本]]',
        '#REDIRECT [[目标页面]]\n[[Category:测试]]',
        '#REDIRECT [[目标页面]] __STATICREDIRECT__',
        // 保留重定向标记前的原有前导空白与空行。
        '  #REDIRECT [[目标页面]]',
        '\n\n#REDIRECT [[目标页面]]',
        // 非合法重定向语法保持原样（全角冒号、无效目标、缺少目标、前置注释、前缀内注释）。
        '#重定向：[[目标页面]]',
        '#REDIRECT：[[Target]]',
        '#重定向 [[Invalid<title>]]',
        '#重定向',
        '#redirect',
        '<!-- comment -->#重定向 [[目标页面]]',
        '#重定向 <!-- comment --> [[目标页面]]',
        // 非文档首行不构成重定向。
        '正文\n#重定向 [[目标页面]]',
        '== 标题 ==\n#redirect [[Target]]',
        // 受保护上下文与模板内部保持原样。
        '<nowiki>#重定向 [[目标页面]]</nowiki>',
        '<pre>#重定向 [[目标页面]]</pre>',
        '<syntaxhighlight lang="wikitext">#重定向 [[目标页面]]</syntaxhighlight>',
        '<poem>\n#重定向 [[目标页面]]\n</poem>',
        '<math>#重定向 [[目标页面]]</math>',
        '<!-- #重定向 [[目标页面]] -->',
        '<includeonly>#重定向 [[目标页面]]</includeonly>',
        '{{Foo|#重定向 [[目标页面]]}}',
    ],
    invalid: [
        // 本地化重定向魔术字统一为标准英文全大写。
        { input: '#重定向 [[目标页面]]', output: '#REDIRECT [[目标页面]]' },
        { input: '#重新導向 [[目標頁面]]', output: '#REDIRECT [[目標頁面]]' },
        { input: '#転送 [[目標ページ]]', output: '#REDIRECT [[目標ページ]]' },
        { input: '#リダイレクト [[目標ページ]]', output: '#REDIRECT [[目標ページ]]' },
        { input: '＃転送 [[目標ページ]]', output: '#REDIRECT [[目標ページ]]' },
        { input: '＃リダイレクト [[目標ページ]]', output: '#REDIRECT [[目標ページ]]' },
        // 英文大小写变体统一为全大写。
        { input: '#redirect [[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#Redirect [[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#rEdIrEcT [[Target]]', output: '#REDIRECT [[Target]]' },
        // 移除可选冒号并规整与目标链接之间的空白为单个空格。
        { input: '#REDIRECT[[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#重定向[[目标页面]]', output: '#REDIRECT [[目标页面]]' },
        { input: '#REDIRECT: [[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#REDIRECT : [[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#REDIRECT:[[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#重定向: [[目标页面]]', output: '#REDIRECT [[目标页面]]' },
        { input: '#重定向:[[目标页面]]', output: '#REDIRECT [[目标页面]]' },
        { input: '#重定向 :  [[目标页面]]', output: '#REDIRECT [[目标页面]]' },
        { input: '#REDIRECT  [[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#REDIRECT\t[[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#REDIRECT\n[[Target]]', output: '#REDIRECT [[Target]]' },
        { input: '#重定向  \n[[目标页面]]', output: '#REDIRECT [[目标页面]]' },
        { input: '＃リダイレクト:\n[[目標ページ]]', output: '#REDIRECT [[目標ページ]]' },
        // 保留前导空白/空行与目标链接之后的原有内容。
        { input: '  #重定向 [[目标页面]]', output: '  #REDIRECT [[目标页面]]' },
        {
            input: '\n\n#重定向:[[目标页面]]\n[[Category:测试]]',
            output: '\n\n#REDIRECT [[目标页面]]\n[[Category:测试]]',
        },
        {
            input: '#重定向 [[目标页面|显示文本]] __静态重定向__',
            output: '#REDIRECT [[目标页面|显示文本]] __静态重定向__',
        },
        {
            input: '#重定向 [[目标页面#章节]]\n<nowiki>#重定向 [[不改写]]</nowiki>',
            output: '#REDIRECT [[目标页面#章节]]\n<nowiki>#重定向 [[不改写]]</nowiki>',
        },
    ],
});

const cloneConfigWithRedirection = (redirection: string[]): Config => {
    const base = Parser.getConfig();
    return {
        ext: [...base.ext],
        html: [[...base.html[0]], [...base.html[1]], [...base.html[2]]],
        namespaces: { ...base.namespaces },
        nsid: { ...base.nsid },
        parserFunction: [
            { ...base.parserFunction[0] },
            { ...base.parserFunction[1] },
            [...base.parserFunction[2]],
            [...base.parserFunction[3]],
        ],
        doubleUnderscore: [
            [...base.doubleUnderscore[0]],
            [...base.doubleUnderscore[1]],
            { ...base.doubleUnderscore[2] },
            { ...base.doubleUnderscore[3] },
        ],
        protocol: base.protocol,
        img: { ...base.img },
        redirection,
        variable: [...base.variable],
        functionHook: [...base.functionHook],
        variants: [...base.variants],
        interwiki: [...base.interwiki],
    };
};

describe('style/redirect-syntax 额外行为', () => {
    it('零配置下默认关闭，不会改写重定向标记', () => {
        const result = tidy('#重定向 [[目标页面]]');
        expect(result.code).toBe('#重定向 [[目标页面]]');
        expect(result.changed).toBe(false);
        expect(result.appliedRules).toEqual([]);
        expect(result.warnings).toEqual([]);
    });

    it('支持通过 tidyAst 原地改写且二次执行幂等', () => {
        const root = Parser.parse('#重定向: [[目标页面]]\n[[Category:测试]]');
        const first = tidyAst(root, {
            parserConfig: Parser.getConfig(),
            rules: { 'style/redirect-syntax': 'on' },
        });
        expect(first).toEqual({
            code: '#REDIRECT [[目标页面]]\n[[Category:测试]]',
            changed: true,
            appliedRules: ['style/redirect-syntax'],
            warnings: [],
        });

        const second = tidyAst(root, {
            parserConfig: Parser.getConfig(),
            rules: { 'style/redirect-syntax': 'on' },
        });
        expect(second).toEqual({
            code: '#REDIRECT [[目标页面]]\n[[Category:测试]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('尊重自定义站点配置：支持自定义重定向词，且站点未启用 #redirect 时保守跳过', () => {
        const prevConfig = Parser.config;
        try {
            Parser.config = cloneConfigWithRedirection(['#redirect', '#自定义跳转']);
            const customKeyword = tidy('#自定义跳转:[[目标页面]]', {
                parserConfig: Parser.getConfig(),
                rules: { 'style/redirect-syntax': 'on' },
            });
            expect(customKeyword).toEqual({
                code: '#REDIRECT [[目标页面]]',
                changed: true,
                appliedRules: ['style/redirect-syntax'],
                warnings: [],
            });

            Parser.config = cloneConfigWithRedirection(['#重定向']);
            const withoutCanonical = tidy('#重定向 [[目标页面]]', {
                parserConfig: Parser.getConfig(),
                rules: { 'style/redirect-syntax': 'on' },
            });
            expect(withoutCanonical).toEqual({
                code: '#重定向 [[目标页面]]',
                changed: false,
                appliedRules: [],
                warnings: [],
            });
        } finally {
            Parser.config = prevConfig;
        }
    });

    it('在 tidyAst 中尊重独立每 AST 重定向配置而不修改全局 Parser.config', () => {
        const options = {
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'style/redirect-syntax': 'on' } as const,
        };

        const customWithCanonical = cloneConfigWithRedirection(['#REDIRECT', '#自定义跳转']);
        const root1 = Parser.parse(
            '#自定义跳转 [[目标页面]]',
            false,
            undefined,
            customWithCanonical,
        );
        expect(tidyAst(root1, { ...options, parserConfig: customWithCanonical })).toEqual({
            code: '#REDIRECT [[目标页面]]',
            changed: true,
            appliedRules: ['style/redirect-syntax'],
            warnings: [],
        });
        expect(tidyAst(root1, { ...options, parserConfig: customWithCanonical })).toEqual({
            code: '#REDIRECT [[目标页面]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        const customWithoutCanonical = cloneConfigWithRedirection(['#仅本地重定向']);
        const root2 = Parser.parse(
            '#仅本地重定向 [[目标页面]]',
            false,
            undefined,
            customWithoutCanonical,
        );
        expect(tidyAst(root2, { ...options, parserConfig: customWithoutCanonical })).toEqual({
            code: '#仅本地重定向 [[目标页面]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
