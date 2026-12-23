import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { createTidier, tidy, tidyAst, type TidyOptions } from '../../../src/index.js';
import { templateName, type TemplateNameOptions } from '../../../src/rules/style/template-name.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

const runTemplateName = (input: string, options?: TemplateNameOptions): ReturnType<typeof tidy> => {
    const config: TidyOptions = {
        parserConfig: Parser.getConfig(),
        categories: { style: 'off', lint: 'off', hygiene: 'off' },
        rules: {
            'style/template-name': options === undefined ? 'on' : ['on', options],
        },
    };
    const first = tidy(input, config);
    const second = tidy(first.code, config);
    expect(second).toEqual({
        code: first.code,
        changed: false,
        appliedRules: [],
        warnings: [],
    });
    return first;
};

runRuleTests(templateName, {
    valid: [
        // 已满足默认风格（首字母大写、单空格分隔、无多余外侧空白）
        '{{Example}}',
        '{{Cite web|title=Test}}',
        '{{Infobox person\n| name = Alice\n}}',
        '{{Infobox person\n  | name = Alice\n}}',
        '{{\n  Infobox person\n  | name = Alice\n}}',
        // 中文与其他无大小写区分文字
        '{{示例模板}}',
        '{{示例 模板|a=1}}',
        // 带引用修饰符且已规范
        '{{subst:Example}}',
        '{{safesubst:Cite web|title=Test}}',
        '{{msg:Example}}',
        '{{raw:Example}}',
        // 带显式命名空间前缀与前导冒号且主体已规范（保留前缀原样）
        '{{Template:Cite web}}',
        '{{template:Cite web}}',
        '{{:Main page}}',
        '{{:Template:Cite web}}',
        '{{User:Alice smith/my tpl}}',
        '{{Talk:Example page}}',
        // 相对子页面且已规范
        '{{/sub page}}',
        '{{../sub page}}',
        // 非普通模板（魔术字、解析器函数、Lua 模块调用）
        '{{#if:1|a|b}}',
        '{{#invoke:module_name|func_name}}',
        '{{CURRENTYEAR}}',
        '{{PAGENAME}}',
        '{{lc:foo_bar}}',
        // 动态模板名（含模板参数或包含控制标签；外层动态名跳过，内层已规范模板不变）
        '{{{{{1}}}}}',
        '{{foo_{{Bar}}|a=1}}',
        '{{foo_<noinclude>bar</noinclude>}}',
        '{{foo_<includeonly>bar</includeonly>}}',
        // 注释穿插在名称内部：保守跳过
        '{{foo<!-- note -->_bar}}',
        '{{foo_<!-- note -->bar}}',
        // 引用修饰符与相对子页面冲突防线：剥离前导下划线会改变语义，跳过
        '{{_subst:foo}}',
        '{{_safesubst:foo}}',
        '{{_msg:foo}}',
        '{{_/sub}}',
        // 非 ASCII 首字母：不修改首字母大小写（避免跨站点/跨版本 ucfirst 分歧）
        '{{über}}',
        '{{пример}}',
        '{{ß}}',
        '{{ა}}',
        '{{ı}}',
        '{{ſ}}',
        '{{ǆ}}',
        { input: '{{Über}}', options: { firstLetter: 'lower' } },
        { input: '{{Пример}}', options: { firstLetter: 'lower' } },
        // 显式保留全部选项
        {
            input: '{{  foo__bar  }}',
            options: {
                firstLetter: 'preserve',
                separator: 'preserve',
                collapseSpaces: false,
                trim: false,
            },
        },
        // 黑白名单未命中或被排除
        {
            input: '{{cite_web|title=Test}}',
            options: { include: ['Infobox'] },
        },
        {
            input: '{{cite_web|title=Test}}',
            options: { exclude: ['Cite web'] },
        },
        {
            input: '{{cite_web|title=Test}}',
            options: { include: [/^Cite/], exclude: ['cite_web'] },
        },
        // 受保护上下文保持原样
        '<nowiki>{{foo_bar}}</nowiki>',
        '<pre>{{foo_bar}}</pre>',
        '<pre format="wikitext">{{foo_bar}}</pre>',
        '<syntaxhighlight lang="wikitext">{{foo_bar}}</syntaxhighlight>',
        '<poem>{{foo_bar}}</poem>',
        '<math>{{foo_bar}}</math>',
        '<!-- {{foo_bar}} -->',
    ],
    invalid: [
        // 默认配置：首字母大写 + 下划线转空格 + 折叠连续分隔符 + 修剪水平空白与首尾下划线
        { input: '{{foo}}', output: '{{Foo}}' },
        { input: '{{foo_bar}}', output: '{{Foo bar}}' },
        { input: '{{foo___bar}}', output: '{{Foo bar}}' },
        { input: '{{foo   bar}}', output: '{{Foo bar}}' },
        { input: '{{foo _ _ bar}}', output: '{{Foo bar}}' },
        { input: '{{  foo_bar  |a=1}}', output: '{{Foo bar|a=1}}' },
        { input: '{{_foo_bar_}}', output: '{{Foo bar}}' },
        { input: '{{ _foo_bar_ |a=1}}', output: '{{Foo bar|a=1}}' },
        // 多行模板名：保护换行及换行后缩进，同时清除行尾水平空白与冗余下划线
        {
            input: '{{ foo_bar   \n|a=1\n}}',
            output: '{{Foo bar\n|a=1\n}}',
        },
        {
            input: '{{ foo_bar  \n  |a=1\n}}',
            output: '{{Foo bar\n  |a=1\n}}',
        },
        {
            input: '{{\n  foo_bar  \n  |a=1\n}}',
            output: '{{\n  Foo bar\n  |a=1\n}}',
        },
        {
            input: '{{  \n  _foo_bar_  \n  |a=1\n}}',
            output: '{{\n  Foo bar\n  |a=1\n}}',
        },
        // 带引用修饰符（保留修饰符本身）
        { input: '{{subst:foo_bar}}', output: '{{subst:Foo bar}}' },
        { input: '{{safesubst:foo_bar|a=1}}', output: '{{safesubst:Foo bar|a=1}}' },
        { input: '{{msg:foo_bar}}', output: '{{msg:Foo bar}}' },
        { input: '{{raw:foo_bar}}', output: '{{raw:Foo bar}}' },
        // 显式命名空间前缀与前导冒号：保留前缀原样，仅格式化主体名
        { input: '{{Template:foo_bar}}', output: '{{Template:Foo bar}}' },
        { input: '{{template:  foo_bar }}', output: '{{template:Foo bar}}' },
        { input: '{{Template:_foo_bar_}}', output: '{{Template:Foo bar}}' },
        { input: '{{Template:\n  foo_bar  \n|a=1}}', output: '{{Template:\n  Foo bar\n|a=1}}' },
        { input: '{{:foo_bar}}', output: '{{:Foo bar}}' },
        { input: '{{:  foo_bar}}', output: '{{:Foo bar}}' },
        { input: '{{_:foo_bar}}', output: '{{:Foo bar}}' },
        { input: '{{_:foo_bar}}', output: '{{_:Foo bar}}', options: { trim: false } },
        { input: '{{:Template:foo_bar}}', output: '{{:Template:Foo bar}}' },
        { input: '{{User:alice_smith/my_tpl}}', output: '{{User:Alice smith/my tpl}}' },
        { input: '{{Talk:foo_bar}}', output: '{{Talk:Foo bar}}' },
        { input: '{{_Template_:foo_bar}}', output: '{{_Template_:Foo bar}}' },
        // 非命名空间冒号：视作普通模板名整体格式化
        { input: '{{foo:bar_baz}}', output: '{{Foo:bar baz}}' },
        // 相对子页面：保留首字符 `/` 或 `..`，仅格式化下划线与空白
        { input: '{{/sub_page}}', output: '{{/sub page}}' },
        { input: '{{../sub__page}}', output: '{{../sub page}}' },
        // 带 `#fragment`：保留片段标识符原样，仅格式化之前标题部分
        { input: '{{foo_bar#sec}}', output: '{{Foo bar#sec}}' },
        { input: '{{foo_bar  #sec}}', output: '{{Foo bar#sec}}' },
        // 注释位于名称外侧：保留注释不动，格式化有效文本
        { input: '{{<!-- note -->foo_bar}}', output: '{{<!-- note -->Foo bar}}' },
        { input: '{{foo_bar<!-- note -->}}', output: '{{Foo bar<!-- note -->}}' },
        // 非 ASCII 首字母：保留首字母原样，但仍格式化下划线与空白
        { input: '{{über_alles}}', output: '{{über alles}}' },
        { input: '{{пример_шаблона}}', output: '{{пример шаблона}}' },
        { input: '{{ß_foo}}', output: '{{ß foo}}' },
        { input: '{{ა_foo}}', output: '{{ა foo}}' },
        // 嵌套模板与动态外层中的合法静态内层模板
        { input: '{{outer_tpl|a={{inner_tpl}}}}', output: '{{Outer tpl|a={{Inner tpl}}}}' },
        { input: '{{foo_{{inner_tpl}}}}', output: '{{foo_{{Inner tpl}}}}' },
        // `firstLetter: 'lower'` 与 `'preserve'`
        {
            input: '{{Foo_bar}}',
            output: '{{foo bar}}',
            options: { firstLetter: 'lower' },
        },
        {
            input: '{{Template:Foo_bar}}',
            output: '{{Template:foo bar}}',
            options: { firstLetter: 'lower' },
        },
        {
            input: '{{foo_bar}}',
            output: '{{foo bar}}',
            options: { firstLetter: 'preserve' },
        },
        // `separator: 'underscore'` 与 `'preserve'`
        {
            input: '{{foo bar   baz}}',
            output: '{{Foo_bar_baz}}',
            options: { separator: 'underscore' },
        },
        {
            input: '{{foo  bar}}',
            output: '{{Foo__bar}}',
            options: { separator: 'underscore', collapseSpaces: false },
        },
        {
            input: '{{foo__bar   baz}}',
            output: '{{Foo_bar baz}}',
            options: { separator: 'preserve', collapseSpaces: true },
        },
        {
            input: '{{foo _ bar}}',
            output: '{{Foo bar}}',
            options: { separator: 'preserve', collapseSpaces: true },
        },
        {
            input: '{{foo_ bar}}',
            output: '{{Foo_bar}}',
            options: { separator: 'preserve', collapseSpaces: true },
        },
        {
            input: '{{foo__bar}}',
            output: '{{Foo__bar}}',
            options: { separator: 'preserve', collapseSpaces: false },
        },
        // `collapseSpaces: false`
        {
            input: '{{foo__bar}}',
            output: '{{Foo  bar}}',
            options: { separator: 'space', collapseSpaces: false },
        },
        // `trim: false`：保留外侧水平空白与主体首尾下划线，但仍格式化主体内部
        {
            input: '{{  foo_bar  |a=1}}',
            output: '{{  Foo bar  |a=1}}',
            options: { trim: false },
        },
        {
            input: '{{_foo_bar_}}',
            output: '{{_Foo bar_}}',
            options: { trim: false },
        },
        {
            input: '{{Template:  foo_bar}}',
            output: '{{Template:  Foo bar}}',
            options: { trim: false },
        },
        {
            input: '{{foo_bar  #sec}}',
            output: '{{Foo bar  #sec}}',
            options: { trim: false },
        },
        // `include` / `exclude` 过滤（支持字符串规范化与正则）
        {
            input: '{{cite_web}} {{infobox_person}}',
            output: '{{cite_web}} {{Infobox person}}',
            options: { include: [/^Infobox/] },
        },
        {
            input: '{{cite_web}} {{infobox_person}}',
            output: '{{cite_web}} {{Infobox person}}',
            options: { exclude: ['cite web'] },
        },
        {
            input: '{{Template:foo_bar}} {{other_tpl}}',
            output: '{{Template:Foo bar}} {{other_tpl}}',
            options: { include: ['Foo bar'] },
        },
    ],
});

describe('style/template-name defaults, site config and APIs', () => {
    it('is disabled by default under zero-config and style category', () => {
        const zero = tidy('{{foo_bar}}');
        expect(zero).toEqual({
            code: '{{foo_bar}}',
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        const withStyle = tidy('{{foo_bar}}', { categories: { style: 'on' } });
        expect(withStyle.changed).toBe(false);
        expect(withStyle.appliedRules).toEqual([]);
    });

    it('respects capitalLinks: false without altering case-sensitive template first letters', () => {
        const previousConfig = Parser.config;
        try {
            const baseConfig = Parser.getConfig();
            Parser.config = {
                ...baseConfig,
                capitalLinks: false,
            };

            // 普通模板首字母大小写敏感，不改首字母，但仍执行下划线转空格与 trim
            const res = runTemplateName('{{ foo_bar }} {{User:alice_smith}} {{:main_page}}');
            expect(res.code).toBe('{{foo bar}} {{User:Alice smith}} {{:main page}}');
            expect(res.appliedRules).toEqual(['style/template-name']);

            // 仅需改首字母时保持原样
            const noop = runTemplateName('{{foo}}');
            expect(noop).toEqual({
                code: '{{foo}}',
                changed: false,
                appliedRules: [],
                warnings: [],
            });
        } finally {
            Parser.config = previousConfig;
        }
    });

    it('falls back safely when case change would collide with a case-sensitive magic word', () => {
        const previousConfig = Parser.config;
        try {
            const baseConfig = Parser.getConfig();
            const [insensitive, sensitive, rawMods, substMods] = baseConfig.parserFunction;
            Parser.config = {
                ...baseConfig,
                parserFunction: [insensitive, { ...sensitive, X: 'customvar' }, rawMods, substMods],
                variable: [...baseConfig.variable, 'customvar'],
            };

            // `{{x}}` 是普通模板，改大写为 `{{X}}` 会变成自定义魔术字，因此跳过
            const blocked = runTemplateName('{{x}}');
            expect(blocked).toEqual({
                code: '{{x}}',
                changed: false,
                appliedRules: [],
                warnings: [],
            });

            // `{{ x }}` 改大写会冲突，但回退首字母后仅 trim 依然安全
            const fallback = runTemplateName('{{ x }}');
            expect(fallback.code).toBe('{{x}}');
            expect(fallback.appliedRules).toEqual(['style/template-name']);
        } finally {
            Parser.config = previousConfig;
        }
    });

    it('respects per-AST custom config in tidyAst without mutating global Parser.config', () => {
        const baseConfig = Parser.getConfig();
        const customConfig = {
            ...baseConfig,
            capitalLinks: false,
            namespaces: {
                ...baseConfig.namespaces,
                10: 'Modèle',
            },
            nsid: {
                ...baseConfig.nsid,
                modèle: 10,
            },
        };

        const options: TidyOptions = {
            parserConfig: customConfig,
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: { 'style/template-name': 'on' },
        };

        const root = Parser.parse(
            '{{Modèle:exemple_test}} {{User:alice_smith}}',
            false,
            undefined,
            customConfig,
        );
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '{{Modèle:exemple test}} {{User:Alice smith}}',
            changed: true,
            appliedRules: ['style/template-name'],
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

    it('respects per-AST custom magic words and skips unnormalized multi-text + comment names in tidyAst', () => {
        const baseConfig = Parser.getConfig();
        const [insensitive, sensitive, rawMods, substMods] = baseConfig.parserFunction;
        const customConfig = {
            ...baseConfig,
            parserFunction: [
                insensitive,
                { ...sensitive, Customvar: 'customvar' },
                rawMods,
                substMods,
            ] as typeof baseConfig.parserFunction,
            variable: [...baseConfig.variable, 'customvar'],
        };

        const options: TidyOptions = {
            parserConfig: customConfig,
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: { 'style/template-name': 'on' },
        };

        const root = Parser.parse('{{customvar}} {{other_tpl}}', false, undefined, customConfig);
        expect(tidyAst(root, options)).toEqual({
            code: '{{customvar}} {{Other tpl}}',
            changed: true,
            appliedRules: ['style/template-name'],
            warnings: [],
        });

        // 构造未 normalize 的 `[text, text, comment]` 模板名，确保保守跳过不发生局部截断。
        const unnormalizedRoot = Parser.parse('{{foo<!-- c -->}}');
        const tpl = unnormalizedRoot.firstChild;
        if (tpl !== undefined && tpl.type !== 'text' && tpl.is('template')) {
            tpl.firstChild.insertAt('bar_', 1);
        }
        const before = unnormalizedRoot.toString();
        expect(tidyAst(unnormalizedRoot, options)).toEqual({
            code: before,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('supports createTidier reuse and rejects invalid options eagerly', () => {
        const tidier = createTidier({
            parserConfig: Parser.getConfig(),
            categories: { style: 'off' },
            rules: {
                'style/template-name': ['on', { firstLetter: 'upper', exclude: ['cite web'] }],
            },
        });
        expect(tidier.tidy('{{cite_web}} {{foo_bar}}').code).toBe('{{cite_web}} {{Foo bar}}');

        const invalidConfigs: ReadonlyArray<Record<string, unknown>> = [
            { firstLetter: 'title' },
            { firstLetter: true },
            { separator: 'dash' },
            { collapseSpaces: 'yes' },
            { trim: 1 },
            { include: 'Infobox' },
            { include: ['   '] },
            { exclude: [123] },
        ];
        for (const bad of invalidConfigs) {
            expect(() =>
                createTidier({
                    rules: {
                        'style/template-name': ['on', bad as TemplateNameOptions],
                    },
                }),
            ).toThrow(TypeError);
        }
    });
});
