import { describe, expect, it } from 'vitest';
import Parser, { type ConfigData } from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { behaviorSwitch } from '../../../src/rules/style/behavior-switch.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(behaviorSwitch, {
    valid: [
        // 已规范的标准英文全大写半角写法。
        '__NOTOC__',
        '__TOC__',
        '__FORCETOC__',
        '__NOEDITSECTION__',
        '__NOGALLERY__',
        '__NOCONTENTCONVERT__',
        '__NOTITLECONVERT__',
        '__ARCHIVEDTALK__',
        '__NOTALK__',
        '__HIDDENCAT__',
        '__INDEX__',
        '__NOINDEX__',
        '__NEWSECTIONLINK__',
        '__NONEWSECTIONLINK__',
        '__STATICREDIRECT__',
        '__NOGLOBAL__',
        '__DISAMBIG__',
        '__EXPECTED_UNCONNECTED_PAGE__',
        // 未被站点配置识别为状态开关的普通文本（含大小写敏感开关误写小写）。
        '__hiddencat__',
        '__index__',
        '__disambig__',
        '__UNKNOWN_SWITCH__',
        '__notoc',
        'notoc__',
        // 受保护上下文内部保持原样。
        '<nowiki>__notoc__ __无目录__ ＿＿目次＿＿</nowiki>',
        '<pre>__notoc__ __NOCC__</pre>',
        '<syntaxhighlight lang="wikitext">__notoc__</syntaxhighlight>',
        '<poem>\n__notoc__\n__无目录__\n</poem>',
        '<math>__notoc__</math>',
        '<!-- __notoc__ __无目录__ ＿＿目次＿＿ -->',
        '<includeonly>__notoc__</includeonly>',
        // 模板、解析器函数、模板参数、分类排序键与字词转换规则内部保持原样。
        '{{Foo|__notoc__=1}}',
        '{{Foo|__notoc__}}',
        '{{Foo|__无目录__}}',
        '{{#ifeq:__notoc__|__notoc__|1|0}}',
        '{{#invoke:Test|main|__nocc__}}',
        '{{{1|__notoc__}}}',
        '[[Category:测试|__notoc__]]',
        '[[Category:测试|__无目录__]]',
        '-{__notoc__}-',
        '-{zh-cn:__notoc__; zh-tw:__无目录__}-',
        // 全角转半角会与左侧文本抢先拼出另一状态开关时保守跳过。
        '__notoc＿＿目次＿＿',
        '__notoc_＿＿目次＿＿',
    ],
    invalid: [
        // 大小写不敏感开关统一全大写。
        { input: '__notoc__', output: '__NOTOC__' },
        { input: '__NoToc__', output: '__NOTOC__' },
        { input: '__toc__', output: '__TOC__' },
        { input: '__ForceToc__', output: '__FORCETOC__' },
        { input: '__noeditsection__', output: '__NOEDITSECTION__' },
        { input: '__nogallery__', output: '__NOGALLERY__' },
        { input: '__archivedtalk__', output: '__ARCHIVEDTALK__' },
        { input: '__notalk__', output: '__NOTALK__' },
        // 英文简写展开为规范英文全称。
        { input: '__NOCC__', output: '__NOCONTENTCONVERT__' },
        { input: '__nocc__', output: '__NOCONTENTCONVERT__' },
        { input: '__NoCC__', output: '__NOCONTENTCONVERT__' },
        { input: '__NOTC__', output: '__NOTITLECONVERT__' },
        { input: '__notc__', output: '__NOTITLECONVERT__' },
        // 本地化别名（不敏感与敏感）统一转为标准英文全大写。
        { input: '__无目录__', output: '__NOTOC__' },
        { input: '__無目錄__', output: '__NOTOC__' },
        { input: '__目录__', output: '__TOC__' },
        { input: '__强显目录__', output: '__FORCETOC__' },
        { input: '__不转换内容__', output: '__NOCONTENTCONVERT__' },
        { input: '__不转换标题__', output: '__NOTITLECONVERT__' },
        { input: '__无段落编辑__', output: '__NOEDITSECTION__' },
        { input: '__隐藏分类__', output: '__HIDDENCAT__' },
        { input: '__索引__', output: '__INDEX__' },
        { input: '__无索引__', output: '__NOINDEX__' },
        { input: '__新段落链接__', output: '__NEWSECTIONLINK__' },
        { input: '__无新段落链接__', output: '__NONEWSECTIONLINK__' },
        { input: '__消除歧义__', output: '__DISAMBIG__' },
        { input: '__静态重定向__', output: '__STATICREDIRECT__' },
        // 全角下划线写法统一转为半角标准英文全大写。
        { input: '＿＿目次＿＿', output: '__TOC__' },
        { input: '＿＿目次非表示＿＿', output: '__NOTOC__' },
        { input: '＿＿内容変換抑制＿＿', output: '__NOCONTENTCONVERT__' },
        { input: '＿＿インデックス＿＿', output: '__INDEX__' },
        { input: '＿＿二重転送解消無効＿＿', output: '__STATICREDIRECT__' },
        // 紧邻普通文本、相邻开关、跨行前驱（无碰撞）等场景。
        { input: '__notoc____toc__', output: '__NOTOC____TOC__' },
        { input: '___notoc___', output: '___NOTOC___' },
        { input: '_＿＿目次＿＿_', output: '___TOC___' },
        { input: 'foo__无目录__bar', output: 'foo__NOTOC__bar' },
        { input: '__notoc\n＿＿目次＿＿', output: '__notoc\n__TOC__' },
        { input: '__foo＿＿目次＿＿', output: '__foo__TOC__' },
        // 常见合法容器：重定向页、noinclude/onlyinclude、标题、表格、HTML 标签、ref、图库说明。
        {
            input: '#REDIRECT [[目标页面]]\n__静态重定向__',
            output: '#REDIRECT [[目标页面]]\n__STATICREDIRECT__',
        },
        { input: '<noinclude>__notoc__</noinclude>', output: '<noinclude>__NOTOC__</noinclude>' },
        {
            input: '<onlyinclude>__无目录__</onlyinclude>',
            output: '<onlyinclude>__NOTOC__</onlyinclude>',
        },
        { input: '== __notoc__ 标题 ==', output: '== __NOTOC__ 标题 ==' },
        { input: '{|\n| __隐藏分类__\n|}', output: '{|\n| __HIDDENCAT__\n|}' },
        { input: '<div>__NoCC__</div>', output: '<div>__NOCONTENTCONVERT__</div>' },
        { input: '<ref>__消除歧义__</ref>', output: '<ref>__DISAMBIG__</ref>' },
        {
            input: '<gallery>\nFile:Example.png|__notoc__\n</gallery>',
            output: '<gallery>\nFile:Example.png|__NOTOC__\n</gallery>',
        },
        // 混合场景：仅规范合法位置的状态开关，保留受保护与字面敏感容器内的原样。
        {
            input: [
                '__无目录__',
                '<nowiki>__notoc__</nowiki>',
                '{{Foo|__nocc__}}',
                '[[Category:测试|__notoc__]]',
                '＿＿目次＿＿',
            ].join('\n'),
            output: [
                '__NOTOC__',
                '<nowiki>__notoc__</nowiki>',
                '{{Foo|__nocc__}}',
                '[[Category:测试|__notoc__]]',
                '__TOC__',
            ].join('\n'),
        },
    ],
});

describe('style/behavior-switch 额外行为', () => {
    it('零配置下默认关闭，不会改写状态开关', () => {
        const result = tidy('__notoc__\n__无目录__\n＿＿目次＿＿');
        expect(result.code).toBe('__notoc__\n__无目录__\n＿＿目次＿＿');
        expect(result.changed).toBe(false);
        expect(result.appliedRules).toEqual([]);
    });

    it('支持通过 tidyAst 原地改写且二次执行幂等', () => {
        const root = Parser.parse('__无目录__\n__nocc__\n＿＿目次＿＿');
        const first = tidyAst(root, {
            parserConfig: Parser.getConfig(),
            rules: { 'style/behavior-switch': 'on' },
        });
        expect(first.code).toBe('__NOTOC__\n__NOCONTENTCONVERT__\n__TOC__');
        expect(first.changed).toBe(true);
        expect(first.appliedRules).toEqual(['style/behavior-switch']);
        expect(first.warnings).toEqual([]);

        const second = tidyAst(root, {
            parserConfig: Parser.getConfig(),
            rules: { 'style/behavior-switch': 'on' },
        });
        expect(second.code).toBe('__NOTOC__\n__NOCONTENTCONVERT__\n__TOC__');
        expect(second.changed).toBe(false);
        expect(second.appliedRules).toEqual([]);
        expect(second.warnings).toEqual([]);
    });

    it('尊重自定义站点配置：纯本地化私有开关与自定义大小写敏感开关', () => {
        const prevConfig = Parser.config;
        const base = Parser.getConfig();
        const customConfig: ConfigData = {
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
                [],
                [],
                {
                    ...base.doubleUnderscore[2],
                    自定义开关: 'custom_local',
                    '＿＿自定义开关＿＿': 'custom_local',
                    '＿＿仅全角＿＿': 'fullwidth_only',
                },
                {
                    ...base.doubleUnderscore[3],
                    CustomCase: 'CUSTOMCASE',
                    自定义敏感: 'CUSTOMCASE',
                },
            ],
            protocol: base.protocol,
            img: { ...base.img },
            redirection: [...base.redirection],
            variable: [...base.variable],
            functionHook: [...base.functionHook],
            variants: [...base.variants],
            interwiki: [...base.interwiki],
        };

        try {
            Parser.config = customConfig;

            // 纯本地化私有开关存在等价半角写法时，将全角下划线转为半角。
            const halfWidthFallback = tidy('＿＿自定义开关＿＿', {
                parserConfig: Parser.getConfig(),
                rules: { 'style/behavior-switch': 'on' },
            });
            expect(halfWidthFallback.code).toBe('__自定义开关__');
            expect(halfWidthFallback.changed).toBe(true);

            // 仅有全角别名而无等价半角别名时，保持原样避免破坏语法。
            const fullWidthOnly = tidy('＿＿仅全角＿＿', {
                parserConfig: Parser.getConfig(),
                rules: { 'style/behavior-switch': 'on' },
            });
            expect(fullWidthOnly.code).toBe('＿＿仅全角＿＿');
            expect(fullWidthOnly.changed).toBe(false);

            // 自定义大小写敏感开关保留配置规定的精确大小写（不盲目转全大写）。
            const customSensitive = tidy('__自定义敏感__', {
                parserConfig: Parser.getConfig(),
                rules: { 'style/behavior-switch': 'on' },
            });
            expect(customSensitive.code).toBe('__CustomCase__');
            expect(customSensitive.changed).toBe(true);
        } finally {
            Parser.config = prevConfig;
        }
    });

    it('respects per-AST custom doubleUnderscore config in tidyAst without mutating global Parser.config', () => {
        const base = Parser.getConfig();
        const customConfig: ConfigData = {
            ...base,
            doubleUnderscore: [
                [...base.doubleUnderscore[0], '自定义开关', '＿＿自定义开关＿＿'],
                [...base.doubleUnderscore[1], 'CustomCase', '自定义敏感'],
                {
                    ...base.doubleUnderscore[2],
                    自定义开关: 'custom_local',
                    '＿＿自定义开关＿＿': 'custom_local',
                },
                {
                    ...base.doubleUnderscore[3],
                    CustomCase: 'CUSTOMCASE',
                    自定义敏感: 'CUSTOMCASE',
                },
            ],
        };

        const options = {
            parserConfig: Parser.getConfig(customConfig),
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'style/behavior-switch': 'on' } as const,
        };
        const root = Parser.parse(
            '＿＿自定义开关＿＿ __自定义敏感__',
            false,
            undefined,
            customConfig,
        );
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '__自定义开关__ __CustomCase__',
            changed: true,
            appliedRules: ['style/behavior-switch'],
            warnings: [],
        });

        const second = tidyAst(root, options);
        expect(second).toEqual({
            code: first.code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('normalizes insensitive switches whose doubleUnderscore[2] canonical value has mixed case', () => {
        const base = Parser.getConfig();
        const customConfig: ConfigData = {
            ...base,
            doubleUnderscore: [
                [...base.doubleUnderscore[0], 'tostring'],
                [...base.doubleUnderscore[1]],
                {
                    ...base.doubleUnderscore[2],
                    tostring: 'toString',
                    TOSTRING: 'toString',
                },
                { ...base.doubleUnderscore[3] },
            ],
        };

        const options = {
            parserConfig: Parser.getConfig(customConfig),
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'style/behavior-switch': 'on' } as const,
        };
        const root = Parser.parse('__tostring__', false, undefined, customConfig);
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '__TOSTRING__',
            changed: true,
            appliedRules: ['style/behavior-switch'],
            warnings: [],
        });

        const second = tidyAst(root, options);
        expect(second).toEqual({
            code: '__TOSTRING__',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
