import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { redundantTemplatePrefix } from '../../../src/rules/hygiene/redundant-template-prefix.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(redundantTemplatePrefix, {
    valid: [
        // 已是简洁模板调用。
        '{{Example}}',
        '{{example|a=1|b=2}}',
        '{{subst:Example}}',
        '{{safesubst:Example}}',
        '{{msg:Example}}',
        '{{raw:Example}}',
        // 主命名空间嵌入与非模板命名空间嵌入。
        '{{:Example}}',
        '{{:Foo:Bar}}',
        '{{User:Example}}',
        '{{Wikipedia:Example}}',
        '{{Help:Example}}',
        '{{Module:Example}}',
        '{{Template talk:Example}}',
        '{{Template_talk:Example}}',
        // 魔术字与解析器函数。
        '{{#if:1|a|b}}',
        '{{#invoke:Module|func}}',
        '{{PAGENAME}}',
        '{{msgnw:Template:Example}}',
        '{{int:Template:Example}}',
        // 双模板前缀或其他命名空间冲突：剥离外层前缀会改变目标页面。
        '{{Template:Template:Example}}',
        '{{模板:Template:Example}}',
        '{{Template:模板:Example}}',
        '{{Template:User:Example}}',
        '{{Template:Talk:Example}}',
        '{{Template:Special:Example}}',
        '{{Template:Media:Example}}',
        '{{Template:Category:Example}}',
        '{{Template:Help:Example}}',
        // 子页面路径与前导冒号冲突：剥离后可能变为相对子页面或主命名空间嵌入。
        '{{Template:/sub}}',
        '{{Template:&#47;sub}}',
        '{{Template:<!-- note -->:Foo}}',
        '{{Template:<!-- note -->/sub}}',
        // 魔术字变量冲突（未带 msg:/raw: 修饰符）。
        '{{Template:PAGENAME}}',
        '{{Template:PAGENAME|arg}}',
        '{{subst:Template:PAGENAME}}',
        '{{safesubst:Template:PAGENAME}}',
        '{{Template:!}}',
        '{{Template:=}}',
        '{{Template:CURRENTYEAR}}',
        '{{Template:<!-- note -->PAGENAME}}',
        // 解析器函数冲突（含半角冒号与带修饰符场景）。
        '{{Template:lc:abc}}',
        '{{Template:FULLPAGENAME:Foo}}',
        '{{Template:int:foo}}',
        '{{Template:msgnw:foo}}',
        '{{msg:Template:lc:abc}}',
        '{{raw:Template:lc:abc}}',
        '{{subst:Template:lc:abc}}',
        '{{Template:lc<!-- note -->:abc}}',
        // 引用修饰符冲突：剥离后次级词会被解析为修饰符。
        '{{Template:subst:Foo}}',
        '{{Template:safesubst:Foo}}',
        '{{Template:msg:Foo}}',
        '{{Template:raw:Foo}}',
        '{{subst:Template:msg:Foo}}',
        '{{msg:Template:subst:Foo}}',
        '{{Template:subst<!-- note -->:Foo}}',
        // 注释截断命名空间前缀或跨注释命名空间冲突。
        '{{Template<!-- note -->:Example}}',
        '{{:<!-- note -->Template:Example}}',
        '{{Template:User<!-- note -->:Foo}}',
        // 动态模板名与包含控制标签。
        '{{Template:{{name}}}}',
        '{{Template:{{{1}}}}}',
        '{{Template:Foo<noinclude>bar</noinclude>}}',
        '{{Template:Foo<includeonly>bar</includeonly>}}',
        // 受保护上下文保持原样。
        '<nowiki>{{Template:Example}}</nowiki>',
        '<pre>{{Template:Example}}</pre>',
        '<pre format="wikitext">{{Template:Example}}</pre>',
        '<syntaxhighlight>{{Template:Example}}</syntaxhighlight>',
        '<poem>{{Template:Example}}</poem>',
        '<math>{{Template:Example}}</math>',
        '<!-- {{Template:Example}} -->',
    ],
    invalid: [
        // 基础规范化（保留原大小写与下划线）。
        { input: '{{Template:Example}}', output: '{{Example}}' },
        { input: '{{template:example}}', output: '{{example}}' },
        { input: '{{TEMPLATE:Foo_bar|a=1}}', output: '{{Foo_bar|a=1}}' },
        { input: '{{T:Example}}', output: '{{Example}}' },
        // 空白与换行最小改写。
        { input: '{{Template: Example}}', output: '{{Example}}' },
        { input: '{{Template:  Example}}', output: '{{Example}}' },
        { input: '{{ Template : Example }}', output: '{{ Example }}' },
        { input: '{{Template:Infobox\n|a=1\n}}', output: '{{Infobox\n|a=1\n}}' },
        { input: '{{Template:\nExample}}', output: '{{\nExample}}' },
        { input: '{{Template\n:Example}}', output: '{{Example}}' },
        // 本地化命名空间别名（来自默认 Parser.config）。
        { input: '{{模板:示例}}', output: '{{示例}}' },
        { input: '{{樣板:示例|参数=值}}', output: '{{示例|参数=值}}' },
        { input: '{{テンプレート:例}}', output: '{{例}}' },
        // 实体编码的模板前缀同样按标题解码规则识别并剥离。
        { input: '{{Tem&#112;late:Example}}', output: '{{Example}}' },
        // 引用修饰符：保留修饰符本身，剥离冗余 Template: 前缀。
        { input: '{{subst:Template:Example}}', output: '{{subst:Example}}' },
        { input: '{{subst: Template:Example}}', output: '{{subst: Example}}' },
        { input: '{{safesubst:Template:Example|1}}', output: '{{safesubst:Example|1}}' },
        { input: '{{msg:Template:Example}}', output: '{{msg:Example}}' },
        { input: '{{raw:Template:Example}}', output: '{{raw:Example}}' },
        // 带 msg:/raw: 修饰符时已强制按模板解析，与魔术字变量同名也可安全剥离。
        { input: '{{msg:Template:PAGENAME}}', output: '{{msg:PAGENAME}}' },
        { input: '{{raw:Template:!}}', output: '{{raw:!}}' },
        // 冗余前导冒号一并剥离。
        { input: '{{:Template:Example}}', output: '{{Example}}' },
        { input: '{{ : Template : Example }}', output: '{{ Example }}' },
        { input: '{{subst::Template:Example}}', output: '{{subst:Example}}' },
        // 保留不截断前缀的 HTML 注释。
        { input: '{{<!-- note -->Template:Example}}', output: '{{<!-- note -->Example}}' },
        { input: '{{Template:Example<!-- note -->}}', output: '{{Example<!-- note -->}}' },
        { input: '{{Template:<!-- note -->Example}}', output: '{{<!-- note -->Example}}' },
        // 含普通冒号（非命名空间、非修饰符、非解析器函数）及片段标识。
        { input: '{{Template:Foo:Bar}}', output: '{{Foo:Bar}}' },
        { input: '{{Template:Example#section}}', output: '{{Example#section}}' },
        // 嵌套模板与允许整理的扩展标签内部。
        {
            input: '{{Template:Outer|a={{模板:Inner|x=1}}}}',
            output: '{{Outer|a={{Inner|x=1}}}}',
        },
        {
            input: '<ref>{{Template:Cite web|title=Example}}</ref>',
            output: '<ref>{{Cite web|title=Example}}</ref>',
        },
    ],
});

describe('hygiene/redundant-template-prefix Parser.config integration', () => {
    it('reads custom template namespace aliases dynamically from Parser.config', () => {
        const previousConfig = Parser.config;
        const baseConfig = Parser.getConfig();
        try {
            Parser.config = {
                ...baseConfig,
                namespaces: {
                    ...baseConfig.namespaces,
                    10: 'Vorlage',
                },
                nsid: {
                    ...baseConfig.nsid,
                    vorlage: 10,
                    'custom template': 10,
                },
            };

            const options = {
                parserConfig: Parser.getConfig(),
                categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
                rules: { 'hygiene/redundant-template-prefix': 'on' } as const,
            };

            const first = tidy(
                '{{Vorlage:Beispiel}} {{Custom_Template:Foo}} {{Vorlage:Vorlage:Nested}}',
                options,
            );
            expect(first).toEqual({
                code: '{{Beispiel}} {{Foo}} {{Vorlage:Vorlage:Nested}}',
                changed: true,
                appliedRules: ['hygiene/redundant-template-prefix'],
                warnings: [],
            });

            const second = tidy(first.code, options);
            expect(second).toEqual({
                code: first.code,
                changed: false,
                appliedRules: [],
                warnings: [],
            });
        } finally {
            Parser.config = previousConfig;
        }
    });

    it('respects per-AST custom config in tidyAst without modifying global Parser.config', () => {
        const baseConfig = Parser.getConfig();
        const customConfig = {
            ...baseConfig,
            namespaces: {
                ...baseConfig.namespaces,
                10: 'Modèle',
            },
            nsid: {
                ...baseConfig.nsid,
                modèle: 10,
            },
        };

        const options = {
            parserConfig: customConfig,
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'hygiene/redundant-template-prefix': 'on' } as const,
        };

        // 全局 Parser.config 未包含 `Modèle`，但传入 tidyAst 的 AST 绑定了 customConfig。
        const root = Parser.parse(
            '{{Modèle:Exemple|a=1}} {{Modèle:Modèle:Keep}}',
            false,
            undefined,
            customConfig,
        );
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '{{Exemple|a=1}} {{Modèle:Modèle:Keep}}',
            changed: true,
            appliedRules: ['hygiene/redundant-template-prefix'],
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

    it('respects per-AST custom magic words in tidyAst when checking prefix-removal conflicts', () => {
        const baseConfig = Parser.getConfig();
        const [insensitive, sensitive, rawMods, substMods] = baseConfig.parserFunction;
        const customConfig = {
            ...baseConfig,
            parserFunction: [
                insensitive,
                { ...sensitive, MYCUSTOMVAR: 'mycustomvar' },
                rawMods,
                substMods,
            ] as typeof baseConfig.parserFunction,
            variable: [...baseConfig.variable, 'mycustomvar'],
        };

        const options = {
            parserConfig: customConfig,
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'hygiene/redundant-template-prefix': 'on' } as const,
        };

        const root = Parser.parse(
            '{{Template:MYCUSTOMVAR}} {{Template:Normal}}',
            false,
            undefined,
            customConfig,
        );
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '{{Template:MYCUSTOMVAR}} {{Normal}}',
            changed: true,
            appliedRules: ['hygiene/redundant-template-prefix'],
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
});
