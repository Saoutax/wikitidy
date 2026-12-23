import { runInNewContext } from 'node:vm';
import { describe, expect, expectTypeOf, it } from 'vitest';
import Parser from 'wikiparser-node';
import { DEFAULT_CATEGORIES, resolveRules } from '../../src/core/config.js';
import { defineRule } from '../../src/core/define-rule.js';
import { runAstPhase, runTidy } from '../../src/core/engine.js';
import { applyPatches, overlapsSortedSpans, selectPatches } from '../../src/core/patch.js';
import type { AstRule, LintFixRule } from '../../src/core/types.js';
import { createTidier, tidy, tidyAst, type TidyOptions } from '../../src/index.js';

const makeAstRule = (
    id: string,
    meta: Partial<AstRule['meta']> = {},
    run: AstRule['run'] = () => false,
): AstRule => ({
    meta: {
        id,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        defaultEnabled: true,
        ...meta,
    },
    run,
});

const makeLintRule = (id: string, fix: LintFixRule['fix']): LintFixRule => ({
    meta: {
        id,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix,
});

describe('default policy', () => {
    it('only enables pure formatting with zero config', () => {
        expect(DEFAULT_CATEGORIES).toEqual({ style: 'on', lint: 'off', hygiene: 'off' });

        expect(tidy('==标题==')).toEqual({
            code: '== 标题 ==',
            changed: true,
            appliedRules: ['style/heading-space'],
            warnings: [],
        });

        const lintResult = tidy('</b/>');
        expect(lintResult.code).toBe('</b/>');
        expect(lintResult.changed).toBe(false);
        expect(lintResult.appliedRules).toEqual([]);

        const hygieneResult = tidy('[[a|a]]');
        expect(hygieneResult.code).toBe('[[a|a]]');
        expect(hygieneResult.changed).toBe(false);
    });

    it('orders enabled rules by phase, then by id', () => {
        const enabled = resolveRules({ categories: { lint: 'on', hygiene: 'on' } });
        expect(enabled.map(({ rule }) => rule.meta.id)).toEqual([
            'lint/charinsert-whitespace',
            'lint/duplicate-attribute',
            'lint/redirect-link-text',
            'lint/self-closing-end-tag',
            'lint/unnecessary-url-encoding',
            'lint/useless-fragment',
            'hygiene/duplicate-category',
            'hygiene/duplicate-image-option',
            'hygiene/redundant-link-pipe',
            'hygiene/redundant-template-prefix',
            'style/extlink-space',
            'style/heading-space',
            'style/list-marker-space',
            'style/trailing-whitespace',
        ]);
    });

    it('orders same-phase rules by explicit order weight before id', () => {
        const enabled = resolveRules({
            rules: {
                'style/heading-blank-lines': 'on',
                'style/max-blank-lines': 'on',
                'style/trailing-categories': 'on',
            },
        });
        const ids = enabled.map(({ rule }) => rule.meta.id);
        expect(ids.indexOf('style/trailing-categories')).toBeLessThan(
            ids.indexOf('style/trailing-whitespace'),
        );
        expect(ids.indexOf('style/trailing-whitespace')).toBeLessThan(
            ids.indexOf('style/heading-blank-lines'),
        );
        expect(ids.indexOf('style/heading-blank-lines')).toBeLessThan(
            ids.indexOf('style/max-blank-lines'),
        );
    });
});

describe('config resolution', () => {
    it('enables a category but still requires `defaultEnabled`', () => {
        const offByDefault = makeAstRule('fake/off', { defaultEnabled: false });
        expect(resolveRules({}, [offByDefault])).toHaveLength(0);
        expect(resolveRules({ rules: { 'fake/off': 'on' } }, [offByDefault])).toHaveLength(1);
    });

    it('gates `unsafe` rules behind `allowUnsafe`, unless forced on', () => {
        const unsafe = makeAstRule('fake/unsafe', { safety: 'unsafe' });
        expect(resolveRules({}, [unsafe])).toHaveLength(0);
        expect(resolveRules({ allowUnsafe: true }, [unsafe])).toHaveLength(1);
        expect(resolveRules({ rules: { 'fake/unsafe': 'on' } }, [unsafe])).toHaveLength(1);
    });

    it('lets an explicit `off` win over an enabled category', () => {
        expect(tidy('==标题==', { rules: { 'style/heading-space': 'off' } })).toEqual({
            code: '==标题==',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('lets an explicit `on` win over a disabled category', () => {
        const result = tidy('[[a|a]]', { rules: { 'hygiene/redundant-link-pipe': 'on' } });
        expect(result.code).toBe('[[a]]');
        expect(result.appliedRules).toEqual(['hygiene/redundant-link-pipe']);
    });

    it('forwards per-rule options', () => {
        const result = tidy('== 标题 ==', {
            rules: { 'style/heading-space': ['on', { spacing: 'never' }] },
        });
        expect(result.code).toBe('==标题==');
    });

    it('rejects unknown rule ids', () => {
        expect(() =>
            tidy('x', { rules: { 'nope/nope': 'on' } as unknown as TidyOptions['rules'] }),
        ).toThrow(RangeError);
    });

    it('rejects unknown category keys', () => {
        expect(() =>
            tidy('x', { categories: { foo: 'on' } as unknown as TidyOptions['categories'] }),
        ).toThrow(RangeError);
    });

    it('shallow-clones per-rule options so caller mutations do not affect createTidier', () => {
        const ruleOpts: { spacing: 'always' | 'never' } = { spacing: 'never' };
        const tidier = createTidier({ rules: { 'style/heading-space': ['on', ruleOpts] } });
        ruleOpts.spacing = 'always';

        expect(tidier.tidy('== 标题 ==').code).toBe('==标题==');
    });

    it('rejects array rule configs not starting with "on"', () => {
        expect(() =>
            tidy('== 标题 ==', {
                rules: {
                    'style/heading-space': ['off', { spacing: 'never' }],
                } as unknown as TidyOptions['rules'],
            }),
        ).toThrow(RangeError);
    });

    it('ignores explicit undefined values in categories and rules', () => {
        const result = tidy('==x==', {
            categories: { style: undefined },
            rules: { 'style/heading-space': undefined },
        });
        expect(result.code).toBe('== x ==');
        expect(result.appliedRules).toEqual(['style/heading-space']);
    });

    it('rejects non-string, invalid rule overrides, invalid categories, and non-boolean allowUnsafe', () => {
        for (const bad of [
            true,
            42,
            'yes',
            'ON',
            {},
            null,
            ['on', null],
            ['on', 123],
            ['on', { spacing: 'never' }, 'extra'],
        ]) {
            expect(() =>
                tidy('== x ==', {
                    rules: { 'style/heading-space': bad } as unknown as TidyOptions['rules'],
                }),
            ).toThrow(RangeError);
        }

        expect(() =>
            tidy('== x ==', {
                categories: { style: 'YES' } as unknown as TidyOptions['categories'],
            }),
        ).toThrow(RangeError);

        expect(() =>
            tidy('== x ==', {
                allowUnsafe: 'true' as unknown as boolean,
            }),
        ).toThrow(RangeError);
    });

    it('rejects non-plain-object categories and rules with RangeError in tidy and createTidier', () => {
        for (const badOptions of [
            { categories: null as never },
            { categories: [] as never },
            { categories: new Map() as never },
            { categories: /re/ as never },
            { rules: null as never },
            { rules: [] as never },
            { rules: new Map() as never },
            { rules: new Set() as never },
            { rules: { 'style/heading-space': ['on', new Map() as never] } },
        ]) {
            expect(() => tidy('== x ==', badOptions)).toThrow(RangeError);
            expect(() => createTidier(badOptions)).toThrow(RangeError);
        }

        const nullProtoCategories = Object.assign(Object.create(null) as object, {
            style: 'on',
        }) as TidyOptions['categories'];
        const nullProtoRuleOptions = Object.assign(Object.create(null) as object, {
            spacing: 'never',
        });
        const nullProtoRules = Object.assign(Object.create(null) as object, {
            'style/heading-space': ['on', nullProtoRuleOptions],
        }) as TidyOptions['rules'];
        const nullProtoConfig: TidyOptions = {
            categories: nullProtoCategories,
            rules: nullProtoRules,
        };
        expect(tidy('== x ==', nullProtoConfig).code).toBe('==x==');
        expect(createTidier(nullProtoConfig).tidy('== x ==').code).toBe('==x==');
    });

    it('ignores Object.prototype keys when resolving custom rule registries', () => {
        const toStringRule = makeAstRule('toString');
        const customRule = makeAstRule('style/custom', { defaultEnabled: false });
        const enabled = resolveRules({ rules: { 'style/custom': 'on' } }, [
            toStringRule,
            customRule,
        ]);
        expect(enabled.map(({ rule }) => rule.meta.id)).toEqual(['style/custom', 'toString']);

        const disabledToString = resolveRules(
            { rules: { toString: 'off', 'style/custom': 'on' } },
            [toStringRule, customRule],
        );
        expect(disabledToString.map(({ rule }) => rule.meta.id)).toEqual(['style/custom']);
    });

    it('accepts cross-realm plain objects from node:vm and rejects cross-realm built-in instances', () => {
        const crossRealmOptions = runInNewContext(`({
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: { 'style/heading-space': ['on', { spacing: 'never' }] },
        })`) as TidyOptions;

        expect(tidy('== x ==', crossRealmOptions)).toEqual({
            code: '==x==',
            changed: true,
            appliedRules: ['style/heading-space'],
            warnings: [],
        });
        expect(createTidier(crossRealmOptions).tidy('== x ==')).toEqual({
            code: '==x==',
            changed: true,
            appliedRules: ['style/heading-space'],
            warnings: [],
        });

        for (const expr of ['new Map()', 'new Set()', '/re/']) {
            const badCrossRealm = runInNewContext(expr) as never;
            for (const badOptions of [
                { categories: badCrossRealm },
                { rules: badCrossRealm },
                { rules: { 'style/heading-space': ['on', badCrossRealm] } },
            ]) {
                expect(() => tidy('== x ==', badOptions)).toThrow(RangeError);
                expect(() => createTidier(badOptions)).toThrow(RangeError);
            }
        }
    });

    it('只读取显式配置，并拒绝伪装成普通对象的嵌套配置', () => {
        const inherited = Object.create({ categories: { style: 'off' } }) as TidyOptions;
        expect(tidy('==x==', inherited)).toEqual(tidy('==x=='));

        const fakePrototype = Object.assign(Object.create(null) as object, { style: 'off' });
        const categories = Object.create(fakePrototype) as NonNullable<TidyOptions['categories']>;
        expect(() => createTidier({ categories })).toThrow(RangeError);
    });

    it('即使非法值无法序列化也保留配置错误类型和字段名', () => {
        const circular: Record<string, unknown> = {};
        circular.self = circular;
        expect(() => createTidier({ allowUnsafe: 1n as never })).toThrow(RangeError);
        expect(() => createTidier({ categories: { style: circular as never } })).toThrow(
            RangeError,
        );
        expect(() => createTidier({ rules: { 'style/heading-space': circular as never } })).toThrow(
            RangeError,
        );
        expect(() =>
            createTidier({ rules: { 'style/heading-space': ['on', { spacing: 1n as never }] } }),
        ).toThrow(/Invalid "spacing" option/u);
    });

    it('infers exact rule ids and per-rule option types on TidyOptions', () => {
        type Rules = NonNullable<TidyOptions['rules']>;
        expectTypeOf<Rules['style/heading-space']>().toEqualTypeOf<
            'on' | 'off' | readonly ['on', { readonly spacing?: 'always' | 'never' }] | undefined
        >();
        expectTypeOf<Rules['lint/self-closing-end-tag']>().toEqualTypeOf<
            'on' | 'off' | undefined
        >();
    });

    it('propagates parsedOptions types and falls back to parseOptions on direct run()', () => {
        let received = 0;
        const customRule = defineRule<{ readonly count?: number }>()({
            meta: {
                id: 'style/custom-parsed',
                category: 'style',
                safety: 'safe',
                phase: 'ast-format',
                defaultEnabled: false,
            },
            parseOptions: options => (typeof options.count === 'number' ? options.count : 1),
            run({ parsedOptions }) {
                expectTypeOf(parsedOptions).toEqualTypeOf<number>();
                received = parsedOptions;
                return false;
            },
        });

        const root = Parser.parse('text');
        const parserConfig = Parser.getConfig();
        const getParserConfig = () => parserConfig;
        customRule.run({ root, getParserConfig, options: { count: 3 } });
        expect(received).toBe(3);

        customRule.run({ root, getParserConfig, options: {}, parsedOptions: 7 });
        expect(received).toBe(7);
    });

    it('rejects mismatched meta.id prefix and default-enabled unsafe rules at compile time', () => {
        const badPrefix = defineRule({
            meta: {
                // @ts-expect-error id 前缀须与 category 一致
                id: 'lint/wrong-prefix',
                category: 'style',
                safety: 'safe',
                phase: 'ast-format',
                defaultEnabled: false,
            },
            run: () => false,
        });

        const badUnsafe = defineRule({
            // @ts-expect-error unsafe 规则必须 defaultEnabled: false
            meta: {
                id: 'style/unsafe-default-on',
                category: 'style',
                safety: 'unsafe',
                phase: 'ast-format',
                defaultEnabled: true,
            },
            run: () => false,
        });

        expect(badPrefix.meta.id).toBe('lint/wrong-prefix');
        expect(badUnsafe.meta.safety).toBe('unsafe');
    });
});

describe('pipeline', () => {
    it('runs all three phases in one call', () => {
        const result = tidy('==标题==\n</b/>\n[[a|a]]', {
            categories: { lint: 'on', hygiene: 'on' },
        });
        expect(result.code).toBe('== 标题 ==\n</b>\n[[a]]');
        expect(result.appliedRules).toEqual([
            'lint/self-closing-end-tag',
            'hygiene/redundant-link-pipe',
            'style/heading-space',
        ]);
    });

    it('aligns lint-fix patch offsets with parser input normalization', () => {
        expect(tidy('x\r\n</b/>', { categories: { lint: 'on' } })).toEqual({
            code: 'x\n</b>',
            changed: true,
            appliedRules: ['lint/self-closing-end-tag'],
            warnings: [],
        });

        expect(tidy('\r\n\r\n\r\n\r\n</b/>xb</i/>\r\n', { categories: { lint: 'on' } })).toEqual({
            code: '\n\n\n\n</b>xb</i>\n',
            changed: true,
            appliedRules: ['lint/self-closing-end-tag'],
            warnings: [],
        });

        expect(tidy('\0\0/></b/>', { categories: { lint: 'on' } })).toEqual({
            code: '/></b>',
            changed: true,
            appliedRules: ['lint/self-closing-end-tag'],
            warnings: [],
        });
    });

    it('normalizes bare CR to LF while staying idempotent and preserving protected contexts', () => {
        for (const input of [
            '\r==x==',
            'a\r==x==',
            '\r----',
            'a\r\0',
            'a\r\x7F',
            '\r\0',
            '\r\0\n',
            '\r\r\n',
        ]) {
            const first = tidy(input);
            const second = tidy(first.code);
            expect(second.code).toBe(first.code);
            expect(first.code).not.toContain('\r');

            const offFirst = tidy(input, { categories: { style: 'off' } });
            const offSecond = tidy(offFirst.code, { categories: { style: 'off' } });
            expect(offSecond.code).toBe(offFirst.code);
            expect(offFirst.code).not.toContain('\r');
        }

        expect(tidy('\r==x==').code).toBe('\n== x ==');
        expect(tidy('a\r\0').code).toBe('a\n');
        expect(tidy('\r\0\n').code).toBe('\n');
        expect(tidy('\r\r\n').code).toBe('\n\n');
        expect(tidy('a\rb').code).toBe('a\nb');
        expect(tidy('<pre>x\ry</pre>').code).toBe('<pre>x\ny</pre>');
        expect(tidy('<nowiki>a\rb</nowiki>').code).toBe('<nowiki>a\nb</nowiki>');
        expect(tidy('<syntaxhighlight>a\rb</syntaxhighlight>').code).toBe(
            '<syntaxhighlight>a\nb</syntaxhighlight>',
        );
        expect(tidy('<poem>a\rb</poem>').code).toBe('<poem>a\nb</poem>');

        expect(tidy('a\r\nb', { categories: { style: 'off' } })).toEqual({
            code: 'a\nb',
            changed: true,
            appliedRules: [],
            warnings: [],
        });
    });

    it('reuses the resolved configuration through createTidier', () => {
        const tidier = createTidier({ categories: { hygiene: 'on' } });
        expect(tidier.tidy('[[a|a]]').code).toBe('[[a]]');

        const root = Parser.parse('==x==');
        expect(tidier.tidyAst(root).code).toBe('== x ==');
        expect(root.toString()).toBe('== x ==');
    });
});

describe('tidyAst', () => {
    it.each([
        ['[https://example.com  示例]', { 'style/extlink-space': 'on' }],
        ['__notoc__', { 'style/behavior-switch': 'on' }],
        ['<br>', { 'style/void-tag-style': ['on', { style: 'xhtml' }] }],
    ] as const)('原地整理 %s 时不替换调用方传入的根节点', (input, rules) => {
        const options: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'off' },
            rules,
        };
        const parent = Parser.parse(input);
        const subtree = parent.firstChild;
        if (!subtree || subtree.type === 'text') {
            throw new Error('需要解析出可传入 tidyAst 的子节点');
        }
        const unchanged = { code: input, changed: false, appliedRules: [], warnings: [] };
        expect(tidyAst(subtree, options)).toEqual(unchanged);
        expect(parent.firstChild).toBe(subtree);
        expect(parent.toString()).toBe(input);
        subtree.remove();
        expect(tidyAst(subtree, options)).toEqual(unchanged);
        expect(tidy(input, options).changed).toBe(true);
    });

    it.each([
        ['<!--line  \n-->', 'comment'],
        ['<poem>line  \n</poem>', 'ext'],
        ['<nowiki>line  \n</nowiki>', 'ext-inner'],
        ['<pre>line  \n</pre>', 'ext-inner'],
        ['<math>line  \n</math>', 'ext-inner'],
        ['<syntaxhighlight>line  \n</syntaxhighlight>', 'ext-inner'],
    ])('preserves the selected protected node in %s', (source, selector) => {
        const root = Parser.parse(source);
        const selected = root.querySelector(selector);
        if (!selected) {
            throw new Error('缺少待测试的受保护节点');
        }
        const before = selected.toString();
        const tidier = createTidier({ rules: { 'lint/self-closing-end-tag': 'on' } });
        const direct = tidyAst(selected);
        const reused = tidier.tidyAst(selected);
        expect(direct.warnings).toEqual([]);
        expect(reused.warnings).toHaveLength(1);
        for (const result of [direct, reused]) {
            expect(result.code).toBe(before);
            expect(result.changed).toBe(false);
            expect(result.appliedRules).toEqual([]);
        }
        expect(root.toString()).toBe(source);
    });

    it('keeps page-level category rules out of a template parameter subtree', () => {
        const source = '{{T|[[Category:A]]\nbody\n[[Category:A]]}}';
        const root = Parser.parse(source);
        const parameter = root.querySelector('parameter-value');
        if (!parameter) {
            throw new Error('缺少待测试的模板参数');
        }
        const result = tidyAst(parameter, {
            rules: { 'style/trailing-categories': 'on', 'hygiene/duplicate-category': 'on' },
        });
        expect(result.changed).toBe(false);
        expect(result.appliedRules).toEqual([]);
        expect(root.toString()).toBe(source);
    });

    it('mutates the given tree in place', () => {
        const root = Parser.parse('==标题==');
        const result = tidyAst(root);

        expect(result.code).toBe('== 标题 ==');
        expect(result.changed).toBe(true);
        expect(result.appliedRules).toEqual(['style/heading-space']);
        expect(result.warnings).toEqual([]);
        expect(root.toString()).toBe('== 标题 ==');
    });

    it('skips enabled lint-fix rules and warns about it', () => {
        const result = tidyAst(Parser.parse('</b/>'), { categories: { lint: 'on' } });

        expect(result.code).toBe('</b/>');
        expect(result.changed).toBe(false);
        expect(result.appliedRules).toEqual([]);
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain('lint/self-closing-end-tag');

        const lintOnlyResult = tidyAst(Parser.parse('</b/>'), {
            categories: { style: 'off', lint: 'on' },
        });
        expect(lintOnlyResult.code).toBe('</b/>');
        expect(lintOnlyResult.changed).toBe(false);
        expect(lintOnlyResult.appliedRules).toEqual([]);
        expect(lintOnlyResult.warnings).toHaveLength(1);
    });
});

describe('patch handling', () => {
    it('drops overlapping patches and reports them', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'a/a', range: [0, 5], text: 'x' },
                { ruleId: 'b/b', range: [3, 8], text: 'y' },
            ],
            '0123456789',
        );

        expect(accepted.map(({ ruleId }) => ruleId)).toEqual(['a/a']);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('b/b');
    });

    it('keeps adjacent non-overlapping patches', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'a/a', range: [0, 3], text: 'X' },
                { ruleId: 'b/b', range: [3, 6], text: 'Y' },
            ],
            '0123456789',
        );

        expect(accepted).toHaveLength(2);
        expect(warnings).toEqual([]);
        expect(applyPatches('0123456789', accepted)).toBe('XY6789');
    });

    it('keeps zero-width insertions at the same offset in acceptance order', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'a/a', range: [2, 2], text: 'x' },
                { ruleId: 'b/b', range: [2, 2], text: 'y' },
            ],
            '0123456789',
        );

        expect(accepted).toHaveLength(2);
        expect(warnings).toEqual([]);
        expect(applyPatches('0123456789', accepted)).toBe('01xy23456789');
    });

    it('treats zero-width insertion at the start of a replacement as colliding', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'ins', range: [2, 2], text: 'X' },
                { ruleId: 'rep', range: [2, 4], text: 'Z' },
            ],
            'abcdef',
        );

        expect(accepted.map(({ ruleId }) => ruleId)).toEqual(['ins']);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('rep');
        expect(applyPatches('abcdef', accepted)).toBe('abXcdef');
    });

    it('keeps zero-width insertion at the end of a replacement regardless of input order', () => {
        const forward = selectPatches(
            [
                { ruleId: 'rep', range: [2, 4], text: 'Z' },
                { ruleId: 'ins', range: [4, 4], text: 'X' },
            ],
            'abcdef',
        );
        const reverse = selectPatches(
            [
                { ruleId: 'ins', range: [4, 4], text: 'X' },
                { ruleId: 'rep', range: [2, 4], text: 'Z' },
            ],
            'abcdef',
        );

        expect(forward.warnings).toEqual([]);
        expect(reverse.warnings).toEqual([]);
        expect(applyPatches('abcdef', forward.accepted)).toBe('abZXef');
        expect(applyPatches('abcdef', reverse.accepted)).toBe('abZXef');
    });

    it('rejects out-of-range and inverted patches', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'a/a', range: [5, 99], text: 'x' },
                { ruleId: 'b/b', range: [-1, 2], text: 'y' },
                { ruleId: 'c/c', range: [2, 1], text: 'z' },
            ],
            'abc',
        );

        expect(accepted).toEqual([]);
        expect(warnings).toHaveLength(3);
        expect(warnings[0]).toContain('[5, 99)');
        expect(warnings[1]).toContain('[-1, 2)');
        expect(warnings[2]).toContain('[2, 1)');
    });

    it('applies non-overlapping patches in ascending order', () => {
        const code = applyPatches('0123456789', [
            { range: [0, 2], text: 'a' },
            { range: [5, 7], text: 'b' },
        ]);

        expect(code).toBe('a234b789');
    });

    it('throws RangeError when applyPatches receives overlapping patches directly', () => {
        expect(() =>
            applyPatches('0123456789', [
                { range: [0, 5], text: 'a' },
                { range: [3, 7], text: 'b' },
            ]),
        ).toThrow(RangeError);
    });
    it('surfaces overlapping and out-of-range lint-fix warnings end-to-end through runTidy', () => {
        const ruleA = makeLintRule('fake/a', () => [{ range: [0, 3], text: 'X' }]);
        const ruleB = makeLintRule('fake/b', () => [
            { range: [2, 5], text: 'Y' },
            { range: [0, 99], text: 'Z' },
        ]);

        const result = runTidy(
            [
                { rule: ruleA, options: {} },
                { rule: ruleB, options: {} },
            ],
            'abcdef',
        );

        expect(result.code).toBe('Xdef');
        expect(result.changed).toBe(true);
        expect(result.appliedRules).toEqual(['fake/a']);
        expect(result.warnings).toHaveLength(2);
        expect(result.warnings[0]).toContain('fake/b');
        expect(result.warnings[0]).toContain('fake/a');
        expect(result.warnings[1]).toContain('[0, 99)');
    });

    it('ignores no-op patches without warning, blocking real patches, or reporting appliedRules', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'noop/empty-insert', range: [2, 2], text: '' },
                { ruleId: 'noop/identical-replace', range: [0, 3], text: 'abc' },
                { ruleId: 'real/replace', range: [1, 4], text: 'XYZ' },
            ],
            'abcdef',
        );

        expect(accepted).toEqual([{ ruleId: 'real/replace', range: [1, 4], text: 'XYZ' }]);
        expect(warnings).toEqual([]);
        expect(applyPatches('abcdef', accepted)).toBe('aXYZef');

        const noopRule: LintFixRule = {
            meta: {
                id: 'fake/noop',
                category: 'lint',
                safety: 'safe',
                phase: 'lint-fix',
                defaultEnabled: true,
            },
            fix: () => [
                { range: [0, 2], text: 'ab' },
                { range: [3, 3], text: '' },
            ],
        };
        const result = runTidy([{ rule: noopRule, options: {} }], 'abcdef');
        expect(result).toEqual({
            code: 'abcdef',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('reports the earliest accepted rule when an unordered patch collides with multiple spans and zero-width points', () => {
        const { accepted, warnings } = selectPatches(
            [
                { ruleId: 'first-span', range: [6, 8], text: 'A' },
                { ruleId: 'second-zero', range: [3, 3], text: 'B' },
                { ruleId: 'third-span', range: [0, 2], text: 'C' },
                { ruleId: 'collide-all', range: [1, 7], text: 'X' },
                { ruleId: 'collide-zero', range: [2, 5], text: 'Y' },
                { ruleId: 'zero-inside-span', range: [7, 7], text: 'Z' },
            ],
            '0123456789',
        );

        expect(accepted.map(({ ruleId }) => ruleId)).toEqual([
            'first-span',
            'second-zero',
            'third-span',
        ]);
        expect(warnings).toHaveLength(3);
        expect(warnings[0]).toContain('first-span');
        expect(warnings[1]).toContain('second-zero');
        expect(warnings[2]).toContain('first-span');
        expect(applyPatches('0123456789', accepted)).toBe('C2B345A89');
    });

    it('handles large batches of non-overlapping patches accurately', () => {
        const count = 2000;
        const source = 'ab'.repeat(count);
        const patches = Array.from({ length: count }, (_, i) => ({
            ruleId: 'bulk/test',
            range: [i * 2, i * 2 + 1] as const,
            text: 'X',
        }));

        const { accepted, warnings } = selectPatches(patches, source);
        expect(accepted).toHaveLength(count);
        expect(warnings).toEqual([]);
        expect(applyPatches(source, accepted)).toBe('Xb'.repeat(count));
    });

    it('checks overlap against sorted non-overlapping spans including empty spans and zero-width points', () => {
        const spans: Array<readonly [number, number]> = [
            [2, 5],
            [7, 7],
            [10, 12],
        ];
        expect(overlapsSortedSpans(spans, 0, 2)).toBe(false);
        expect(overlapsSortedSpans(spans, 2, 2)).toBe(true);
        expect(overlapsSortedSpans(spans, 4, 4)).toBe(true);
        expect(overlapsSortedSpans(spans, 5, 5)).toBe(false);
        expect(overlapsSortedSpans(spans, 5, 7)).toBe(false);
        expect(overlapsSortedSpans(spans, 7, 7)).toBe(false);
        expect(overlapsSortedSpans(spans, 6, 8)).toBe(true);
        expect(overlapsSortedSpans(spans, 7, 9)).toBe(false);
        expect(overlapsSortedSpans(spans, 8, 10)).toBe(false);
        expect(overlapsSortedSpans(spans, 9, 11)).toBe(true);
        expect(overlapsSortedSpans(spans, 12, 15)).toBe(false);
    });
});

describe('fail fast', () => {
    it('propagates rule errors instead of swallowing them', () => {
        const boom = makeAstRule('fake/boom', { phase: 'ast-fix' }, () => {
            throw new Error('boom');
        });

        expect(() => runAstPhase([{ rule: boom, options: {} }], Parser.parse('x'))).toThrow('boom');
    });
});

describe('edge inputs', () => {
    it('handles empty, blank-line-only, and comment-only inputs idempotently', () => {
        for (const input of ['', '\n\n', '<!-- 注释 -->\n']) {
            const first = tidy(input);
            expect(first.code).toBe(input);
            expect(first.changed).toBe(false);
            expect(first.appliedRules).toEqual([]);
            expect(first.warnings).toEqual([]);

            const second = tidy(first.code);
            expect(second.code).toBe(first.code);
            expect(second.changed).toBe(false);
        }
    });

    it('computes lint-fix patch offsets in UTF-16 code units for astral characters', () => {
        // `𝄞` 与 `🎵` 各占 2 个 UTF-16 码元。
        const result = tidy('𝄞🎵</b/>', { categories: { lint: 'on' } });
        expect(result.code).toBe('𝄞🎵</b>');
        expect(result.appliedRules).toEqual(['lint/self-closing-end-tag']);
        expect(result.warnings).toEqual([]);
    });

    it('never mutates the global Parser.config', () => {
        const beforeRef = Parser.config;
        const beforeSnapshot = structuredClone(Parser.config);
        tidy('==标题==\n[[a|a]]\n</b/>', { categories: { lint: 'on', hygiene: 'on' } });
        expect(Parser.config).toBe(beforeRef);
        expect(Parser.config).toEqual(beforeSnapshot);
    });

    it('validates options eagerly in createTidier including per-rule options', () => {
        expect(() =>
            createTidier({ rules: { 'nope/nope': 'on' } as unknown as TidyOptions['rules'] }),
        ).toThrow(RangeError);
        expect(() => createTidier({ allowUnsafe: 'yes' as unknown as boolean })).toThrow(
            RangeError,
        );
        expect(() =>
            createTidier({
                rules: { 'style/heading-space': ['on', { spacing: 'bad' as never }] },
            }),
        ).toThrow(TypeError);
        expect(() =>
            createTidier({
                rules: { 'style/heading-blank-lines': ['on', { before: 2 as never }] },
            }),
        ).toThrow(TypeError);
        expect(() =>
            createTidier({
                rules: { 'style/template-layout': ['on', { minParams: 0 }] },
            }),
        ).toThrow(TypeError);
        expect(() =>
            createTidier({
                rules: { 'style/trailing-categories': ['on', { categoryStyle: 'bad' as never }] },
            }),
        ).toThrow(TypeError);
        expect(() =>
            createTidier({
                rules: { 'style/void-tag-style': ['on', { style: 'bad' as never }] },
            }),
        ).toThrow(TypeError);
        expect(() =>
            createTidier({
                rules: {
                    'style/list-marker-space': ['on', { includeDefinition: 'yes' as never }],
                },
            }),
        ).toThrow(TypeError);
    });
});
