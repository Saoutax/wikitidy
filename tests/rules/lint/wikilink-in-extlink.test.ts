import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { wikilinkInExtlink } from '../../../src/rules/lint/wikilink-in-extlink.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(wikilinkInExtlink, {
    valid: [
        // 正常外链与独立内链保持原样。
        '[https://example.com 示例文本]',
        '[[Foo]]',
        '[[Foo|bar]]',
        // 外链中已显式取消链接的文件嵌入保持原样。
        '[https://example.com [[File:Example.png|link=]]]',
        // 外链中嵌套 <ref>（上游为 ref-in-link 且无权威 fix）保持原样。
        '[https://example.com <ref>[[Foo]]</ref>]',
        // 受保护上下文保持原样。
        '<nowiki>[https://example.com [[Foo]]]</nowiki>',
        '<!-- [https://example.com [[Foo]]] -->',
        '<pre>[https://example.com [[Foo|bar]]]</pre>',
        '<pre format="wikitext">[https://example.com [[Foo|bar]]]</pre>',
        '<syntaxhighlight>[https://example.com [[Foo|bar]]]</syntaxhighlight>',
        '<poem>[https://example.com [[Foo|bar]]]</poem>',
        '<math>[https://example.com [[Foo|bar]]]</math>',
    ],
    invalid: [
        {
            input: '[https://example.com [[Foo]]]',
            output: '[https://example.com Foo]',
        },
        {
            input: '[https://example.com [[Foo|bar]]]',
            output: '[https://example.com bar]',
        },
        {
            input: '[https://example.com [[Foo]] [[Bar|baz]]]',
            output: '[https://example.com Foo baz]',
        },
        {
            input: '[https://example.com [[File:Example.png]]]',
            output: '[https://example.com [[File:Example.png|link=]]]',
        },
        {
            input: '[https://example.com [[File:Example.png|link=Bar]]]',
            output: '[https://example.com [[File:Example.png|link=]]]',
        },
        {
            input: '[https://example.com [[File:Example.png|thumb|[[Foo]]]]]',
            output: '[https://example.com [[File:Example.png|thumb|Foo|link=]]]',
        },
    ],
});

describe('lint/wikilink-in-extlink 默认策略与阶段约束', () => {
    const sample = '[https://example.com [[Foo|bar]]]';

    it('零配置默认与仅开启 lint 分类（含 allowUnsafe）时不启用，需显式开启', () => {
        expect(tidy(sample).changed).toBe(false);
        expect(tidy(sample, { categories: { lint: 'on' } }).changed).toBe(false);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).changed).toBe(false);
    });

    it('在 rules 中显式启用规则时生效', () => {
        const byRule = tidy(sample, {
            rules: { 'lint/wikilink-in-extlink': 'on' },
        });
        expect(byRule.code).toBe('[https://example.com bar]');
        expect(byRule.appliedRules).toContain('lint/wikilink-in-extlink');
    });

    it('tidyAst() 会跳过 lint-fix 规则并通过 warnings 提示', () => {
        const root = Parser.parse(sample);
        const result = tidyAst(root, {
            rules: { 'lint/wikilink-in-extlink': 'on' },
        });
        expect(result.changed).toBe(false);
        expect(result.code).toBe(sample);
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain('lint/wikilink-in-extlink');
    });
});
