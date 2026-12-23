import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidyAst } from '../../../src/index.js';
import { rules } from '../../../src/rules/index.js';
import { loadRuleDocs } from '../shared/rule-docs.js';
import { hasOptionFields } from './option-fields.js';
import { getDefaultRuleIds, playgroundRuleIds } from './rules.js';
import { runPlayground } from './run.js';

describe('静态试用页', () => {
    it('使用浏览器包和上游默认配置', () => {
        const root = Parser.parse('<nowiki>[[Foo%20Bar]]</nowiki>');
        expect(root.type).toBe('root');
        expect(root.firstChild?.type).toBe('ext');
        expect(Object.hasOwn(globalThis, 'Parser')).toBe(false);
        expect(Parser.viewOnly).toBe(false);
    });

    it('合并相邻文本并移除空文本，保留链接语法分隔符', () => {
        const root = Parser.parse('');
        root.replaceChildren('', '甲', '乙', '');
        const removed = root.childNodes[2];
        if (!removed) {
            throw new Error('需要一个待合并的文本节点');
        }
        expect(removed.parentNode).toBe(root);
        root.normalize();
        expect(root.childNodes.map(node => node.toString())).toEqual(['甲乙']);
        expect(removed.parentNode).toBeUndefined();
        expect(removed.getRootNode()).toBe(removed);
        root.insertAt(removed);
        expect(removed.parentNode).toBe(root);
        expect(root.toString()).toBe('甲乙乙');

        const link = Parser.parse('[[目标|标签]]').firstChild;
        if (!link?.is('link')) {
            throw new Error('需要解析出用于验证分隔符的链接节点');
        }
        link.insertAt('甲');
        link.insertAt('乙');
        const original = link.toString();
        link.normalize();
        expect(link.toString()).toBe(original);
        expect(link.childNodes.slice(-2).map(node => node.toString())).toEqual(['甲', '乙']);
    });

    it('替换节点后可将原节点插入另一棵语法树', () => {
        const root = Parser.parse('[https://example.com  甲]');
        const removed = root.firstChild;
        const replacement = Parser.parse('[https://example.org 乙]').firstChild;
        if (!removed?.is('ext-link') || !replacement?.is('ext-link')) {
            throw new Error('需要两个外链节点');
        }
        removed.safeReplaceWith(replacement);
        expect(root.toString()).toBe('[https://example.org 乙]');
        expect(replacement.parentNode).toBe(root);
        expect(removed.parentNode).toBeUndefined();
        expect(removed.getRootNode()).toBe(removed);

        const destination = Parser.parse('');
        destination.insertAt(removed);
        expect(removed.parentNode).toBe(destination);
        expect(removed.getRootNode()).toBe(destination);
        expect(destination.toString()).toBe('[https://example.com  甲]');
    });

    it('选择四条默认规则，全部取消时保持输入不变', () => {
        const ruleIds = getDefaultRuleIds(loadRuleDocs('en').map(({ meta }) => meta));
        expect(ruleIds).toEqual([
            'style/extlink-space',
            'style/heading-space',
            'style/list-marker-space',
            'style/trailing-whitespace',
        ]);
        const input = '==Title==\n*Item  \n';
        expect(runPlayground({ input, ruleIds })).toEqual({
            code: '== Title ==\n* Item\n',
            changed: true,
            appliedRules: [
                'style/heading-space',
                'style/list-marker-space',
                'style/trailing-whitespace',
            ],
            warnings: [],
        });
        expect(runPlayground({ input, ruleIds: [] })).toEqual({
            code: input,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('开放全部内置规则并拒绝未知 ID', () => {
        const expected = rules.map(({ meta }) => meta.id).toSorted();
        expect(playgroundRuleIds.toSorted()).toEqual(expected);
        for (const locale of ['en', 'zh'] as const) {
            expect(
                loadRuleDocs(locale)
                    .map(({ meta }) => meta.id)
                    .toSorted(),
            ).toEqual(expected);
        }
        expect(() => runPlayground({ input: '', ruleIds: ['style/unknown'] })).toThrow(RangeError);
    });

    it('仅应用已选规则的选项，保留显式的 false 和 0', () => {
        const input = '前文\n\n== 标题 ==\n;术语:定义\n*项目';
        const result = runPlayground({
            input,
            ruleIds: ['style/heading-blank-lines', 'style/list-marker-space'],
            ruleOptions: {
                'style/heading-space': { spacing: 'never' },
                'style/heading-blank-lines': { before: 0 },
                'style/list-marker-space': { includeDefinition: false },
            },
        });
        expect(result).toEqual({
            code: '前文\n== 标题 ==\n;术语:定义\n* 项目',
            changed: true,
            appliedRules: ['style/list-marker-space', 'style/heading-blank-lines'],
            warnings: [],
        });
        for (const rule of rules) {
            expect(hasOptionFields(rule.meta.id)).toBe('parseOptions' in rule);
        }
    });

    it('传递 Worker 可克隆的正则匹配及禁用全局分隔符的空列表', () => {
        const input = '{{GlobalTpl|a::1|bc=2}}\n{{DisabledTpl|a::1|bc=2}}\n{{Skip|a::1|bc=2}}';
        const request = {
            input,
            ruleIds: ['style/template-layout'],
            ruleOptions: {
                'style/template-layout': {
                    minParams: 2,
                    include: [/Tpl$/i],
                    customSeparators: ['::'],
                    templateCustomSeparators: { DisabledTpl: [] },
                },
            },
        };
        expect(runPlayground(structuredClone(request)).code).toBe(
            '{{GlobalTpl\n|a :: 1\n|bc = 2\n}}\n{{DisabledTpl|a::1|bc=2}}\n{{Skip|a::1|bc=2}}',
        );
    });

    it('组合执行修复、清理和格式整理，保留受保护内容', () => {
        const ruleIds = [
            'style/heading-space',
            'style/extlink-space',
            'lint/unnecessary-url-encoding',
            'hygiene/redundant-link-pipe',
        ];
        const protectedInput = [
            '<nowiki>[[Foo%20Bar]]</nowiki>',
            '<pre>[[Foo%20Bar]]</pre>',
            '<syntaxhighlight>[[Foo%20Bar]]</syntaxhighlight>',
            '<poem>[[Foo%20Bar]]</poem>',
            '<math>[[Foo%20Bar]]</math>',
            '<!-- [[Foo%20Bar]] -->',
        ].join('\n');
        const input = `==Title==\n[[Foo%20Bar]] [[Foo|Foo]] [https://example.org   Link]\n${protectedInput}`;
        const code = `== Title ==\n[[Foo Bar]] [[Foo]] [https://example.org Link]\n${protectedInput}`;
        expect(runPlayground({ input, ruleIds })).toEqual({
            code,
            changed: true,
            appliedRules: [
                'lint/unnecessary-url-encoding',
                'hygiene/redundant-link-pipe',
                'style/extlink-space',
                'style/heading-space',
            ],
            warnings: [],
        });
        expect(runPlayground({ input: code, ruleIds })).toEqual({
            code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it.each([
        {
            name: '分类去重后整理文末分类',
            input: '[[Category:A]]\n正文\n[[Category:A]]\n[[Category:B]]',
            code: '正文\n\n[[Category:A]]\n[[Category:B]]',
            ruleIds: ['hygiene/duplicate-category', 'style/trailing-categories'],
        },
        {
            name: '修复自闭合标签并清理标题加粗',
            input: '== <b>标题<b /> ==\n<SPAN id="{{值}}" <!-- 保留 --> />\n<nowiki><b>原文<b /></nowiki>',
            code: '== 标题 ==\n<SPAN id="{{值}}" <!-- 保留 -->></SPAN>\n<nowiki><b>原文<b /></nowiki>',
            ruleIds: [
                'lint/misplaced-self-closing-tag',
                'lint/invalid-self-closing-tag',
                'hygiene/redundant-heading-bold',
            ],
        },
        {
            name: '统一空元素写法后整理模板布局',
            input: '{{Example|a=<BR />|b=2|c=3|d=4|e=5|f=6}}',
            code: '{{Example\n|a = <br>\n|b = 2\n|c = 3\n|d = 4\n|e = 5\n|f = 6\n}}',
            ruleIds: ['style/void-tag-style', 'style/template-layout'],
        },
    ])('$name，二次整理无改动', ({ input, code, ruleIds }) => {
        expect(runPlayground({ input, ruleIds })).toEqual({
            code,
            changed: true,
            appliedRules: ruleIds,
            warnings: [],
        });
        expect(runPlayground({ input: code, ruleIds })).toEqual({
            code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('跨维基前缀与分类命名空间同名时保留重复链接', () => {
        const input = '[[Category:A]]\n[[Category:A]]';
        const root = Parser.parse(input, false, undefined, {
            ...Parser.getConfig(),
            interwiki: ['category'],
        });
        expect(tidyAst(root, { rules: { 'hygiene/duplicate-category': 'on' } })).toEqual({
            code: input,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('含 interwiki 配置时多次解析 category.link 并协同去重与整理文末分类', () => {
        const baseConfig = Parser.getConfig();
        const options = {
            rules: {
                'hygiene/duplicate-category': 'on',
                'style/trailing-categories': 'on',
            },
        } as const;

        // 同一 interwiki 配置下多个无前缀分类：多次读取 category.link 均正确去重并移至文末
        const plainConfig = { ...baseConfig, interwiki: ['fr', 'ja'] };
        const plainRoot = Parser.parse(
            '[[Category:A]]\n正文\n[[Category:A]]\n[[Category:B]]\n[[分类:B]]',
            false,
            undefined,
            plainConfig,
        );
        const plainCategories = plainRoot.querySelectorAll('category');
        expect(
            plainCategories.map(cat => (cat.is('category') ? cat.link.interwiki : undefined)),
        ).toEqual(['', '', '', '']);
        expect(
            plainCategories.map(cat => (cat.is('category') ? cat.link.interwiki : undefined)),
        ).toEqual(['', '', '', '']);
        expect(tidyAst(plainRoot, options)).toEqual({
            code: '正文\n\n[[Category:A]]\n[[Category:B]]',
            changed: true,
            appliedRules: ['hygiene/duplicate-category', 'style/trailing-categories'],
            warnings: [],
        });
        expect(tidyAst(plainRoot, options)).toEqual({
            code: '正文\n\n[[Category:A]]\n[[Category:B]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // 切换含 category 的新 interwiki 配置：跨维基分类保留重复，普通别名分类正常去重，且二者均移至文末
        const mixedConfig = { ...baseConfig, interwiki: ['fr', 'category'] };
        const mixedInput = '[[Category:A]]\n正文\n[[Category:A]]\n[[分类:B]]\n[[分类:B]]';
        const mixedRoot = Parser.parse(mixedInput, false, undefined, mixedConfig);
        const mixedCategories = mixedRoot.querySelectorAll('category');
        expect(
            mixedCategories.map(cat => (cat.is('category') ? cat.link.interwiki : undefined)),
        ).toEqual(['category', 'category', '', '']);
        expect(tidyAst(mixedRoot, options)).toEqual({
            code: '正文\n\n[[Category:A]]\n[[Category:A]]\n[[分类:B]]',
            changed: true,
            appliedRules: ['hygiene/duplicate-category', 'style/trailing-categories'],
            warnings: [],
        });
        expect(tidyAst(mixedRoot, options)).toEqual({
            code: '正文\n\n[[Category:A]]\n[[Category:A]]\n[[分类:B]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('保留被注释分隔的全局语言转换标记及其加粗文本', () => {
        const ruleIds = ['hygiene/redundant-heading-bold'];
        for (const flag of ['A<!-- 保留 -->', '<!-- 保留 -->H']) {
            const input = `== -{${flag}|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==`;
            expect(runPlayground({ input, ruleIds })).toEqual({
                code: input,
                changed: false,
                appliedRules: [],
                warnings: [],
            });
        }
    });

    it('展开内层标签后仍保留可能用作外层闭合的自闭合标签', () => {
        const ruleIds = ['lint/invalid-self-closing-tag'];
        const input = '<span class="a">文本<span id="b" /><span/>';
        const code = '<span class="a">文本<span id="b"></span><span/>';
        expect(runPlayground({ input, ruleIds })).toEqual({
            code,
            changed: true,
            appliedRules: ruleIds,
            warnings: [],
        });
        expect(runPlayground({ input: code, ruleIds })).toEqual({
            code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
