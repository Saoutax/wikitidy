import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { createTidier, tidy, tidyAst, type TidyOptions } from '../../src/index.js';

const tidyIdempotently = (input: string, options: TidyOptions): string => {
    const first = tidy(input, options);
    expect(first.warnings).toEqual([]);

    const second = tidy(first.code, options);
    expect(second).toEqual({
        code: first.code,
        changed: false,
        appliedRules: [],
        warnings: [],
    });
    return first.code;
};

describe('three-phase pipeline fixture', () => {
    it('显式站点配置贯穿文本修补、重新解析和 AST 整理', () => {
        const base = Parser.getConfig();
        const parserConfig = { ...base, protocol: `${base.protocol}|customproto://` };
        const options = {
            parserConfig,
            rules: { 'lint/self-closing-end-tag': 'on' },
        } as const;
        const input = '<b>正文</b/> [customproto://example.com   示例]';
        const code = '<b>正文</b> [customproto://example.com 示例]';
        expect(tidy(input, options)).toEqual({
            code,
            changed: true,
            appliedRules: ['lint/self-closing-end-tag', 'style/extlink-space'],
            warnings: [],
        });
        const tidier = createTidier(options);
        expect(tidier.tidy(code)).toEqual({
            code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        const root = Parser.parse(
            '[customproto://example.com   示例]',
            false,
            undefined,
            parserConfig,
        );
        const astOptions = { parserConfig };
        expect(createTidier(astOptions).tidyAst(root)).toEqual({
            code: '[customproto://example.com 示例]',
            changed: true,
            appliedRules: ['style/extlink-space'],
            warnings: [],
        });
        expect(tidyAst(root, astOptions)).toEqual({
            code: '[customproto://example.com 示例]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('省略站点配置时继续修补语法和整理标题，报告无法安全改写的外链', () => {
        const input = '==标题==\n<b>正文</b/> [https://example.com   示例]';
        const code = '== 标题 ==\n<b>正文</b> [https://example.com   示例]';
        const options = { rules: { 'lint/self-closing-end-tag': 'on' } } as const;
        const warnings = [
            'Missing parserConfig; skipped site-dependent edits: style/extlink-space',
        ];

        expect(tidy(input, options)).toEqual({
            code,
            changed: true,
            appliedRules: ['lint/self-closing-end-tag', 'style/heading-space'],
            warnings,
        });
        expect(createTidier(options).tidy(code)).toEqual({
            code,
            changed: false,
            appliedRules: [],
            warnings,
        });
        expect(tidyAst(Parser.parse(code))).toEqual({
            code,
            changed: false,
            appliedRules: [],
            warnings,
        });
    });

    it('清理制表符后折叠空行，保留预格式化空格行', () => {
        const input = 'A\n\t\n\nB\n\n\n pre\n \n more';
        const options = { rules: { 'style/max-blank-lines': 'on' } } as const;
        expect(tidyIdempotently(input, options)).toBe('A\n\nB\n\n pre\n \n more');
        expect(tidy(input, options).appliedRules).toEqual([
            'style/trailing-whitespace',
            'style/max-blank-lines',
        ]);
    });

    it('保留标题指定间距，限制豁免的相邻标题间空行', () => {
        const input = 'A\n\n\n== H ==\n\n\n\n== I ==\nB';
        expect(
            tidyIdempotently(input, {
                rules: {
                    'style/heading-blank-lines': ['on', { before: 0, after: 1 }],
                    'style/max-blank-lines': 'on',
                },
            }),
        ).toBe('A\n== H ==\n\n== I ==\n\nB');
    });

    it('分类去重和重排后折叠正文空行', () => {
        const input = 'A\n\n[[Category:X]]\n\n[[Category:Y]]\n\nB\n[[Category:X]]';
        expect(
            tidyIdempotently(input, {
                rules: {
                    'hygiene/duplicate-category': 'on',
                    'style/trailing-categories': 'on',
                    'style/max-blank-lines': 'on',
                },
            }),
        ).toBe('A\n\nB\n\n[[Category:X]]\n[[Category:Y]]');
    });

    it('先去重和重排分类，再清理行尾、整理标题并限制空行', () => {
        const input = '[[en:Page]]\nA\n[[Category:X]]\n== H ==\n\nB\n\t\n\nC\n[[Category:X]]\n';
        const options: TidyOptions = {
            rules: {
                'hygiene/duplicate-category': 'on',
                'style/trailing-categories': ['on', { langlinkPrefixes: ['en'] }],
                'style/trailing-whitespace': 'on',
                'style/heading-blank-lines': 'on',
                'style/max-blank-lines': 'on',
            },
        };
        expect(tidyIdempotently(input, options)).toBe(
            'A\n\n== H ==\nB\n\nC\n\n[[Category:X]]\n\n[[en:Page]]\n',
        );
        expect(tidy(input, options).appliedRules).toEqual([
            'hygiene/duplicate-category',
            'style/trailing-categories',
            'style/trailing-whitespace',
            'style/heading-blank-lines',
            'style/max-blank-lines',
        ]);
    });

    it('正文上限为两行时仍尊重标题和分类设置', () => {
        const input = 'A\n== H ==\nB\n\n\n\nC\n\n[[Category:X]]';
        expect(
            tidyIdempotently(input, {
                rules: {
                    'style/trailing-categories': ['on', { blankLines: 0 }],
                    'style/heading-blank-lines': ['on', { before: 1, after: 1 }],
                    'style/max-blank-lines': ['on', { max: 2 }],
                },
            }),
        ).toBe('A\n\n== H ==\n\nB\n\n\nC\n[[Category:X]]');
    });

    it('先化简模板前缀，再去重参数并整理布局', () => {
        const options: TidyOptions = {
            parserConfig: Parser.getConfig(),
            rules: {
                'hygiene/redundant-template-prefix': 'on',
                'hygiene/duplicate-template-arg': 'on',
                'style/template-layout': ['on', { minParams: 2 }],
            },
        };
        const input = '{{T|x={{Template:U}}|y=2|x={{U}}}}';
        expect(tidyIdempotently(input, options)).toBe('{{T\n|y = 2\n|x = {{U}}\n}}');
    });

    it('chains lint-fix, ast-fix and ast-format idempotently', () => {
        const input = [
            '==导语<!--keep-->==',
            '这里有<b>粗体</b/>、[[示例页面|示例页面]]与[[#节|#节]]，以及<nowiki>==保留==</nowiki>。',
        ].join('\n');

        const expected = [
            '== 导语<!--keep--> ==',
            '这里有<b>粗体</b>、[[示例页面]]与[[#节|#节]]，以及<nowiki>==保留==</nowiki>。',
        ].join('\n');

        const first = tidy(input, { categories: { lint: 'on', hygiene: 'on' } });
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: [
                'lint/self-closing-end-tag',
                'hygiene/redundant-link-pipe',
                'style/heading-space',
            ],
            warnings: [],
        });

        const second = tidy(first.code, { categories: { lint: 'on', hygiene: 'on' } });
        expect(second).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});

describe('multi-rule interaction and conflict regression', () => {
    it('站点把受保护标签解析成普通 HTML 时跳过全文改写', () => {
        const input = '<pre>\n正文  \n==标题==\n*条目\n[[Category:A#片段]]\n</pre>\n==外部标题==';
        const options = { categories: { lint: 'on', hygiene: 'on' } } as const;
        const previousConfig = Parser.config;
        const base = Parser.getConfig();
        const config = { ...base, ext: base.ext.filter(name => name !== 'pre') };

        expect(tidyIdempotently(input, options)).toBe(
            input.replace('==外部标题==', '== 外部标题 =='),
        );
        try {
            Parser.config = config;
            expect(tidy(input, options)).toEqual({
                code: input,
                changed: false,
                appliedRules: [],
                warnings: [],
            });
            expect(tidyIdempotently(input, options)).toBe(input);
        } finally {
            Parser.config = previousConfig;
        }

        const ast = Parser.parse(input, false, undefined, config);
        expect(ast.firstChild?.type).toBe('html');
        const heading = ast.querySelector('heading');
        expect(heading).toBeDefined();
        if (!heading) {
            throw new Error('需要解析出普通 HTML 开始标签后的同级标题');
        }
        for (const parserConfig of [undefined, config]) {
            expect(tidyAst(heading, { parserConfig })).toEqual({
                code: '==标题==',
                changed: false,
                appliedRules: [],
                warnings: [],
            });
        }
        expect(ast.toString()).toBe(input);
    });

    it('移除分类时保留伪标题、行内标记边界和预格式化空格行', () => {
        const input =
            '==正常标题==\n==不是标题==[[Category:A]]\n{[[Category:B]]{模板}}\n 预格式化\n \n[[Category:C]]\n \n 后续\n[[Category:A]]';
        const options = {
            categories: { hygiene: 'on' },
            rules: { 'style/heading-blank-lines': 'on', 'style/trailing-categories': 'on' },
        } as const;
        const output = tidyIdempotently(input, options);
        expect(output).toBe(
            '== 正常标题 ==\n==不是标题==[[Category:A]]\n{[[Category:B]]{模板}}\n 预格式化\n \n \n 后续\n\n[[Category:C]]',
        );
        expect(Parser.parse(output).querySelectorAll('heading')).toHaveLength(1);
        expect(Parser.parse(output).querySelectorAll('template')).toHaveLength(0);
    });

    it('修复嵌入控制区外的自闭合标签，区内及跨界配对保持原样', () => {
        const input =
            '<noinclude><b>粗体<b/><span /></noinclude><onlyinclude>{{t|<span />}}</onlyinclude>\n==标题==\n<b>正文<b/><span />';
        const options = {
            parserConfig: Parser.getConfig(),
            rules: {
                'lint/invalid-self-closing-tag': 'on',
                'lint/misplaced-self-closing-tag': 'on',
            },
        } as const;
        expect(tidyIdempotently(input, options)).toBe(
            '<noinclude><b>粗体<b/><span /></noinclude><onlyinclude>{{t|<span />}}</onlyinclude>\n== 标题 ==\n<b>正文</b><span></span>',
        );
    });

    it('拆分表格单元格并修复重复属性时保留表格行文字', () => {
        const input =
            '{|\n|-cory cory of sdsu class=x class=x\n| <span id="a" id="a">x</span>\nb || c\n|}';
        const options = {
            rules: { 'lint/duplicate-attribute': 'on', 'lint/inline-table-pipe': 'on' },
        } as const;
        expect(tidyIdempotently(input, options)).toBe(
            '{|\n|-cory cory of sdsu  class=x\n| <span  id="a">x</span>\nb\n| c\n|}',
        );
    });

    it('keeps category sort order and preformatted text after comments', () => {
        const options: TidyOptions = {
            categories: { hygiene: 'on' },
            rules: { 'style/trailing-categories': 'on' },
        };
        const source =
            '[[Category:A|先]]\n<!--注释--> 代码 [[Category:A|后]]  \n[[Category:B]]\n==标题==';
        const expected =
            '[[Category:A|先]]\n<!--注释--> 代码 [[Category:A|后]]  \n== 标题 ==\n\n[[Category:B]]';
        expect(tidyIdempotently(source, options)).toBe(expected);
        const open = '[[Category:A]]\n==标题== <!-- 未闭合';
        expect(tidyIdempotently(open, options)).toBe('[[Category:A]]\n== 标题 == <!-- 未闭合');
    });

    it('preserves nested definition lists and comment-only headings while tidying line endings', () => {
        const input = '== <!-- 保留 --> ==\n;;;术语:定义  \n';
        const options: TidyOptions = {
            rules: { 'style/heading-space': ['on', { spacing: 'never' }] },
        };

        const code = tidyIdempotently(input, options);
        expect(code).toBe('== <!-- 保留 --> ==\n;;; 术语: 定义\n');
        expect(Parser.parse(code).toHtml()).toBe(Parser.parse(input).toHtml());
    });

    it('coordinates style/trailing-categories and style/heading-blank-lines without tug-of-war', () => {
        const bothDefault: TidyOptions = {
            rules: {
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': 'on',
            },
        };

        // 空标题紧邻文末分类：不与 trailing-categories 的 blankLines 来回拉扯
        expect(tidyIdempotently('== 标题 ==\n[[Category:A]]', bothDefault)).toBe(
            '== 标题 ==\n\n[[Category:A]]',
        );
        expect(tidyIdempotently('== 标题 ==\n\n[[Category:A]]\n', bothDefault)).toBe(
            '== 标题 ==\n\n[[Category:A]]\n',
        );

        // 标题与正文间夹着分类：先移走分类再收口标题后空行，单遍收敛
        expect(tidyIdempotently('== 标题 ==\n\n[[Category:A]]\n\n内容', bothDefault)).toBe(
            '== 标题 ==\n内容\n\n[[Category:A]]',
        );

        // 反向配置组合（after: 1, blankLines: 0）同样不来回拉扯
        expect(
            tidyIdempotently('== 标题 ==\n[[Category:A]]', {
                rules: {
                    'style/heading-blank-lines': ['on', { before: 1, after: 1 }],
                    'style/trailing-categories': ['on', { blankLines: 0 }],
                },
            }),
        ).toBe('== 标题 ==\n[[Category:A]]');

        // 正文与标题间夹着空行与分类（before: 0）：单遍收敛
        expect(
            tidyIdempotently('正文\n\n[[Category:A]]\n== 标题 ==', {
                rules: {
                    'style/heading-blank-lines': ['on', { before: 0, after: 0 }],
                    'style/trailing-categories': 'on',
                },
            }),
        ).toBe('正文\n== 标题 ==\n\n[[Category:A]]');

        // 连续标题间夹着分类（allowConsecutive: false）：单遍收敛
        expect(
            tidyIdempotently('== 标题 1 ==\n[[Category:A]]\n== 标题 2 ==', {
                rules: {
                    'style/heading-blank-lines': [
                        'on',
                        { before: 0, after: 0, allowConsecutive: false },
                    ],
                    'style/trailing-categories': 'on',
                },
            }),
        ).toBe('== 标题 1 ==\n== 标题 2 ==\n\n[[Category:A]]');

        // 显式配置的跨语言链接紧邻文末空标题：同样不来回拉扯
        const withLanglinks: TidyOptions = {
            rules: {
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': ['on', { langlinkPrefixes: ['en'] }],
            },
        };
        expect(tidyIdempotently('== 标题 ==\n[[en:Foo]]', withLanglinks)).toBe(
            '== 标题 ==\n\n[[en:Foo]]',
        );
        expect(tidyIdempotently('== 标题 ==\n\n[[en:Foo]]', withLanglinks)).toBe(
            '== 标题 ==\n\n[[en:Foo]]',
        );
        expect(tidyIdempotently('== 标题 ==\n\n[[en:Foo]]\n\n正文', withLanglinks)).toBe(
            '== 标题 ==\n正文\n\n[[en:Foo]]',
        );
    });

    it('runs style/trailing-whitespace before style/heading-blank-lines for tab-only blank lines', () => {
        const opts: TidyOptions = {
            rules: { 'style/heading-blank-lines': 'on' },
        };

        expect(tidyIdempotently('段落\n\t\n== 标题 ==\n正文', opts)).toBe(
            '段落\n\n== 标题 ==\n正文',
        );
        expect(tidyIdempotently('== 标题 ==\n\t\n正文', opts)).toBe('== 标题 ==\n正文');
        expect(tidyIdempotently('== 标题 ==   \n\t \n正文', opts)).toBe('== 标题 ==\n正文');
        expect(
            tidyIdempotently('== 标题 1 ==\n\t \n== 标题 2 ==', {
                rules: {
                    'style/heading-blank-lines': [
                        'on',
                        { before: 1, after: 0, allowConsecutive: false },
                    ],
                },
            }),
        ).toBe('== 标题 1 ==\n\n== 标题 2 ==');
    });

    it('keeps mixed-line leading categories in place so list/heading rules stay idempotent', () => {
        const opts: TidyOptions = {
            rules: { 'style/trailing-categories': 'on' },
        };

        expect(tidyIdempotently('[[Category:A]]*item', opts)).toBe('[[Category:A]]*item');
        expect(tidyIdempotently('[[Category:A]] *item', opts)).toBe('[[Category:A]] *item');
        expect(tidyIdempotently('[[Category:A]]==标题==', opts)).toBe('[[Category:A]]==标题==');
        expect(tidyIdempotently('<!-- c -->[[Category:A]]*item', opts)).toBe(
            '<!-- c -->[[Category:A]]*item',
        );
        expect(tidyIdempotently('[[Category:A]]*item [[Category:B]]', opts)).toBe(
            '[[Category:A]]*item\n\n[[Category:B]]',
        );
        // 混合行首移除分类后会露出模板等非文本节点时，同样在多规则下保守不动并满足幂等。
        const dupAndTrail: TidyOptions = {
            categories: { hygiene: 'on' },
            rules: { 'style/trailing-categories': 'on' },
        };
        expect(tidyIdempotently('[[Category:A]] {{stub}}\n[[Category:A|X]]', dupAndTrail)).toBe(
            '[[Category:A]] {{stub}}\n\n[[Category:A|X]]',
        );
    });

    it('preserves <poem> and <pre format="wikitext"> across all safe style, lint and hygiene rules', () => {
        const allSafe: TidyOptions = {
            categories: { style: 'on', lint: 'on', hygiene: 'on' },
            rules: {
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': 'on',
                'style/void-tag-style': 'on',
            },
        };
        const protectedInput = [
            '<poem>',
            'a [https://example.com   b] [[c|c]] [[Category:Foo#bar]] </b/>  ',
            '</poem>',
            '<pre format="wikitext">',
            '==Title==',
            '[[a|a]] [https://example.com   b] [[Category:Foo#bar]] </b/>  ',
            '</pre>',
        ].join('\n');

        expect(tidyIdempotently(protectedInput, allSafe)).toBe(protectedInput);
    });

    it('applies lint/unnecessary-url-encoding and lint/useless-fragment together without false overlap', () => {
        const opts: TidyOptions = { categories: { lint: 'on' } };
        const first = tidy('[[Category:Foo%20Bar#baz]]', opts);
        expect(first).toEqual({
            code: '[[Category:Foo Bar]]',
            changed: true,
            appliedRules: ['lint/unnecessary-url-encoding', 'lint/useless-fragment'],
            warnings: [],
        });

        const second = tidy(first.code, opts);
        expect(second).toEqual({
            code: '[[Category:Foo Bar]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('coordinates hygiene/duplicate-category with style/trailing-categories and style/heading-blank-lines', () => {
        const opts: TidyOptions = {
            rules: {
                'hygiene/duplicate-category': 'on',
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': 'on',
            },
        };

        const input = [
            '== 标题 ==',
            '[[Category:A]]',
            '',
            '正文',
            '',
            '[[Category:B]]',
            '[[Category:A|排序]]',
            '[[Category:B]]',
        ].join('\n');

        const expected = ['== 标题 ==', '正文', '', '[[Category:B]]', '[[Category:A|排序]]'].join(
            '\n',
        );

        expect(tidyIdempotently(input, opts)).toBe(expected);
    });

    it('chains lint/useless-fragment before hygiene/duplicate-category in a single pass', () => {
        const opts: TidyOptions = {
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/useless-fragment': 'on',
                'hygiene/duplicate-category': 'on',
            },
        };

        const first = tidy('[[Category:Foo#bar]]\n[[Category:Foo]]', opts);
        expect(first).toEqual({
            code: '[[Category:Foo]]',
            changed: true,
            appliedRules: ['lint/useless-fragment', 'hygiene/duplicate-category'],
            warnings: [],
        });

        const second = tidy(first.code, opts);
        expect(second).toEqual({
            code: '[[Category:Foo]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('chains hygiene/redundant-heading-bold with hygiene/redundant-link-pipe, lint fixes and style/heading-space', () => {
        const boldAndPipe: TidyOptions = {
            categories: { style: 'off', lint: 'off', hygiene: 'on' },
            rules: { 'hygiene/redundant-heading-bold': 'on' },
        };
        const firstPipe = tidy("== [[示例|'''示例''']] ==", boldAndPipe);
        expect(firstPipe).toEqual({
            code: '== [[示例]] ==',
            changed: true,
            appliedRules: ['hygiene/redundant-heading-bold', 'hygiene/redundant-link-pipe'],
            warnings: [],
        });
        expect(tidy(firstPipe.code, boldAndPipe)).toEqual({
            code: '== [[示例]] ==',
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // 紧邻等号与标题内部多余空白在 style/heading-space 的 always / never 模式下均单遍幂等
        expect(
            tidyIdempotently("=='''=标题='''==", {
                rules: {
                    'hygiene/redundant-heading-bold': 'on',
                    'style/heading-space': ['on', { spacing: 'always' }],
                },
            }),
        ).toBe('== =标题= ==');
        expect(
            tidyIdempotently("=='''=标题='''==", {
                rules: {
                    'hygiene/redundant-heading-bold': 'on',
                    'style/heading-space': ['on', { spacing: 'never' }],
                },
            }),
        ).toBe('== =标题= ==');
        expect(
            tidyIdempotently("== ''' 标题 ''' ==", {
                rules: {
                    'hygiene/redundant-heading-bold': 'on',
                    'style/heading-space': 'on',
                },
            }),
        ).toBe('== 标题 ==');

        // 与 lint-fix 规则联动：先修复错误闭合标签或孤立引号，再移除冗余加粗并收口空格
        expect(
            tidyIdempotently('== <b>标题</b/> ==', {
                categories: { lint: 'on' },
                rules: { 'hygiene/redundant-heading-bold': 'on' },
            }),
        ).toBe('== 标题 ==');
        expect(
            tidyIdempotently("== <b>标题</b> '' ==", {
                rules: {
                    'lint/unbalanced-heading-quote': 'on',
                    'hygiene/redundant-heading-bold': 'on',
                    'style/heading-space': 'on',
                },
            }),
        ).toBe('== 标题 ==');

        // 标题内同时含 ''' 与末尾孤立 '' 时，两条 unsafe 规则在两遍内收敛至稳定结果
        const quoteCombo: TidyOptions = {
            rules: {
                'lint/unbalanced-heading-quote': 'on',
                'hygiene/redundant-heading-bold': 'on',
                'style/heading-space': 'on',
            },
        };
        const pass1 = tidy("== '''标题''' '' ==", quoteCombo);
        expect(pass1.code).toBe("== 标题 '' ==");
        const pass2 = tidy(pass1.code, quoteCombo);
        expect(pass2.code).toBe('== 标题 ==');
        expect(tidy(pass2.code, quoteCombo)).toEqual({
            code: '== 标题 ==',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('produces identical idempotent output between tidy() and tidyAst() with all AST rules enabled', () => {
        const opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', hygiene: 'on' },
            rules: {
                'hygiene/redundant-heading-bold': 'on',
                'lint/misplaced-self-closing-tag': 'on',
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': 'on',
                'style/void-tag-style': 'on',
            },
        };
        const input = [
            "=='''标题'''==   ",
            '段落 [[Foo|Foo]] 与 [https://example.com   <BR/>] 和 <small>x<small/>   ',
            '*项目1   ',
            ';术语:定义   ',
            '[[Category:A]]   ',
            "==[[标题2|'''标题2''']]==   ",
            '\t',
            '第二段   ',
        ].join('\n');

        const expected = [
            '== 标题 ==',
            '段落 [[Foo]] 与 [https://example.com <br>] 和 <small>x</small>',
            '* 项目1',
            '; 术语: 定义',
            '',
            '== [[标题2]] ==',
            '第二段',
            '',
            '[[Category:A]]',
        ].join('\n');

        expect(tidyIdempotently(input, opts)).toBe(expected);

        const root = Parser.parse(input);
        const astFirst = tidyAst(root, opts);
        expect(astFirst.code).toBe(expected);
        expect(astFirst.warnings).toEqual([]);

        const astSecond = tidyAst(root, opts);
        expect(astSecond).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('coordinates style/template-layout with trailing-whitespace, heading-blank-lines, trailing-categories and hygiene rules', () => {
        const opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', hygiene: 'on' },
            rules: {
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': 'on',
                'style/void-tag-style': 'on',
                'style/template-layout': [
                    'on',
                    {
                        minParams: 2,
                        style: 'aligned',
                        customSeparators: ['::'],
                        trailingSpaceOnEmptyValue: true,
                    },
                ],
            },
        };

        const input = [
            '{{Infobox|名称=[[页面|页面]]|note=第一行<br/>第二行|empty=|tag::值}}   ',
            '[[Category:示例]]',
            '==导语==   ',
            '正文内容。   ',
        ].join('\n');

        const expected = [
            '{{Infobox',
            '|名称  = [[页面]]',
            '|note  = 第一行<br>第二行',
            '|empty = ',
            '|tag   :: 值',
            '}}',
            '',
            '== 导语 ==',
            '正文内容。',
            '',
            '[[Category:示例]]',
        ].join('\n');

        expect(tidyIdempotently(input, opts)).toBe(expected);
    });

    it('chains hygiene/redundant-template-prefix before style/template-layout and other hygiene rules', () => {
        const opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', hygiene: 'on' },
            rules: {
                'style/template-layout': [
                    'on',
                    {
                        minParams: 2,
                        include: ['Infobox'],
                    },
                ],
            },
        };

        const input = [
            '==导语==',
            '{{Template:Infobox|名称=[[示例|示例]]|子项={{模板:Tag|值}}}}',
        ].join('\n');

        const expected = [
            '== 导语 ==',
            '{{Infobox',
            '|名称 = [[示例]]',
            '|子项 = {{Tag|值}}',
            '}}',
        ].join('\n');

        const first = tidy(input, opts);
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: [
                'hygiene/redundant-link-pipe',
                'hygiene/redundant-template-prefix',
                'style/heading-space',
                'style/template-layout',
            ],
            warnings: [],
        });

        const second = tidy(first.code, opts);
        expect(second).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('chains lint/misplaced-self-closing-tag before hygiene/redundant-heading-bold and hygiene/redundant-link-pipe in a single pass', () => {
        const opts: TidyOptions = {
            categories: { style: 'on', lint: 'off', hygiene: 'on' },
            rules: {
                'lint/misplaced-self-closing-tag': 'on',
                'hygiene/redundant-heading-bold': 'on',
            },
        };

        const simple = tidy('==<b>标题<b/>==', opts);
        expect(simple).toEqual({
            code: '== 标题 ==',
            changed: true,
            appliedRules: [
                'lint/misplaced-self-closing-tag',
                'hygiene/redundant-heading-bold',
                'style/heading-space',
            ],
            warnings: [],
        });
        expect(tidyIdempotently('==<b>标题<b/>==', opts)).toBe('== 标题 ==');

        const linked = tidy('==[[页面|<b>页面<b/>]]==', opts);
        expect(linked).toEqual({
            code: '== [[页面]] ==',
            changed: true,
            appliedRules: [
                'lint/misplaced-self-closing-tag',
                'hygiene/redundant-heading-bold',
                'hygiene/redundant-link-pipe',
                'style/heading-space',
            ],
            warnings: [],
        });
        expect(tidyIdempotently('==[[页面|<b>页面<b/>]]==', opts)).toBe('== [[页面]] ==');
    });

    it('runs style/void-tag-style before style/template-layout so aligned keys stay single-pass idempotent', () => {
        const equalOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            rules: {
                'style/void-tag-style': 'on',
                'style/template-layout': ['on', { minParams: 2, style: 'aligned' }],
            },
        };
        const equalExpected = ['{{Infobox', '|a<br> = 1', '|long  = 2', '}}'].join('\n');
        expect(tidyIdempotently('{{Infobox|a<br/>=1|long=2}}', equalOpts)).toBe(equalExpected);

        const customOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            rules: {
                'style/void-tag-style': 'on',
                'style/template-layout': [
                    'on',
                    { minParams: 2, style: 'aligned', customSeparators: ['::'] },
                ],
            },
        };
        const customExpected = ['{{Infobox', '|a<br> :: 1', '|long  :: 2', '}}'].join('\n');
        expect(tidyIdempotently('{{Infobox|a<br/>::1|long::2}}', customOpts)).toBe(customExpected);
    });

    it('chains lint/self-closing-end-tag, hygiene/redundant-template-prefix, style/template-name and style/template-layout in a single pass', () => {
        const opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', lint: 'off', hygiene: 'on' },
            rules: {
                'lint/self-closing-end-tag': 'on',
                'hygiene/redundant-template-prefix': 'on',
                'style/template-name': 'on',
                'style/template-layout': ['on', { minParams: 2, style: 'aligned', pipeIndent: 2 }],
            },
        };

        const input = '{{ Template:infobox_person |name=<b>Alice</b/>|bio=Writer}}';
        const expected = [
            '{{Infobox person',
            '  |name = <b>Alice</b>',
            '  |bio  = Writer',
            '}}',
        ].join('\n');

        const first = tidy(input, opts);
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: [
                'lint/self-closing-end-tag',
                'hygiene/redundant-template-prefix',
                'style/template-name',
                'style/template-layout',
            ],
            warnings: [],
        });

        const second = tidy(first.code, opts);
        expect(second).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('keeps style/template-name and style/template-layout idempotent with pipeIndent and multiline names', () => {
        const opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'style/template-name': 'on',
                'style/template-layout': ['on', { minParams: 2, pipeIndent: 2 }],
            },
        };

        const input = '{{ foo_bar  \n  |a=1\n  |b=2\n}}';
        const expected = ['{{Foo bar', '  |a = 1', '  |b = 2', '}}'].join('\n');
        expect(tidyIdempotently(input, opts)).toBe(expected);

        const nested = '{{Outer\n  |a = 1\n  |b = {{ foo_bar |x=1|y=2}}\n}}';
        expect(tidyIdempotently(nested, opts)).toBe(
            '{{Outer\n  |a = 1\n  |b = {{Foo bar\n    |x = 1\n    |y = 2\n  }}\n}}',
        );
    });

    it('chains lint/redirect-link-text and style/behavior-switch on redirect and regular pages idempotently', () => {
        const redirectOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/redirect-link-text': 'on',
                'style/behavior-switch': 'on',
            },
        };
        const redirectFirst = tidy('#REDIRECT [[目标|说明]]\n__静态重定向__  ', redirectOpts);
        expect(redirectFirst).toEqual({
            code: '#REDIRECT [[目标]]\n__STATICREDIRECT__',
            changed: true,
            appliedRules: [
                'lint/redirect-link-text',
                'style/behavior-switch',
                'style/trailing-whitespace',
            ],
            warnings: [],
        });
        expect(tidy(redirectFirst.code, redirectOpts)).toEqual({
            code: redirectFirst.code,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        const pageOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            rules: {
                'style/behavior-switch': 'on',
                'style/heading-blank-lines': 'on',
                'style/trailing-categories': 'on',
            },
        };
        const pageInput = [
            '__无目录__',
            '[[Category:甲]]',
            '==导语==',
            '正文内容 ＿＿目次＿＿',
            '__nocc__  ',
        ].join('\n');
        const pageExpected = [
            '__NOTOC__',
            '',
            '== 导语 ==',
            '正文内容 __TOC__',
            '__NOCONTENTCONVERT__',
            '',
            '[[Category:甲]]',
        ].join('\n');
        expect(tidyIdempotently(pageInput, pageOpts)).toBe(pageExpected);
    });

    it('chains lint/invalid-image-parameter, lint/blank-alt, lint/useless-fragment and hygiene/duplicate-image-option idempotently', () => {
        const opts: TidyOptions = {
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/invalid-image-parameter': 'on',
                'lint/blank-alt': 'on',
                'lint/useless-fragment': 'on',
                'hygiene/duplicate-image-option': 'on',
            },
        };

        // 综合场景：去锚点、移除 frame 下无效宽度与空白 alt=，再单遍清理重复选项。
        const combinedInput = '[[File:Example.png#frag|frame|100px|frame|alt=|right|right|说明]]';
        const combinedExpected = '[[File:Example.png|frame|right|说明]]';
        const combinedFirst = tidy(combinedInput, opts);
        expect(combinedFirst).toEqual({
            code: combinedExpected,
            changed: true,
            appliedRules: [
                'lint/blank-alt',
                'lint/invalid-image-parameter',
                'lint/useless-fragment',
                'hygiene/duplicate-image-option',
            ],
            warnings: [],
        });
        expect(tidy(combinedFirst.code, opts)).toEqual({
            code: combinedExpected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // 级联收敛：lint-fix 先将 200pxpx 修正为 200px，ast-fix 同遍完成重复宽度去重。
        const cascadeFirst = tidy('[[File:Example.png|200pxpx|200px]]', opts);
        expect(cascadeFirst).toEqual({
            code: '[[File:Example.png|200px]]',
            changed: true,
            appliedRules: ['lint/invalid-image-parameter', 'hygiene/duplicate-image-option'],
            warnings: [],
        });
        expect(tidy(cascadeFirst.code, opts)).toEqual({
            code: '[[File:Example.png|200px]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // `<gallery>` 场景：移除无效图片选项与空白 alt=，并去重合法重复选项。
        const galleryInput =
            '<gallery>\nFile:Example.png|thumb|link=首页|link=首页|alt=|说明\n</gallery>';
        const galleryExpected = '<gallery>\nFile:Example.png|link=首页|说明\n</gallery>';
        const galleryFirst = tidy(galleryInput, opts);
        expect(galleryFirst).toEqual({
            code: galleryExpected,
            changed: true,
            appliedRules: [
                'lint/blank-alt',
                'lint/invalid-image-parameter',
                'hygiene/duplicate-image-option',
            ],
            warnings: [],
        });
        expect(tidy(galleryFirst.code, opts)).toEqual({
            code: galleryExpected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('chains lint/self-closing-end-tag, lint/misplaced-self-closing-tag, lint/invalid-self-closing-tag and style/void-tag-style idempotently', () => {
        const html5Opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/self-closing-end-tag': 'on',
                'lint/misplaced-self-closing-tag': 'on',
                'lint/invalid-self-closing-tag': 'on',
                'hygiene/redundant-heading-bold': 'on',
                'style/void-tag-style': ['on', { style: 'html5' }],
            },
        };

        const input = [
            '== 文本<b/> ==',
            '<div>旧块</div/>',
            '<small>笔误闭合<small/>',
            '<div style="clear:both" /><span id="a" /><br/><p /><li />',
            '<span>前<span id="anchor" />后<span />',
        ].join('\n');

        const expectedHtml5 = [
            '== 文本 ==',
            '<div>旧块</div>',
            '<small>笔误闭合</small>',
            '<div style="clear:both"></div><span id="a"></span><br><p /><li />',
            '<span>前<span id="anchor"></span>后<span />',
        ].join('\n');

        const firstHtml5 = tidy(input, html5Opts);
        expect(firstHtml5).toEqual({
            code: expectedHtml5,
            changed: true,
            appliedRules: [
                'lint/self-closing-end-tag',
                'lint/misplaced-self-closing-tag',
                'lint/invalid-self-closing-tag',
                'hygiene/redundant-heading-bold',
                'style/void-tag-style',
            ],
            warnings: [],
        });
        expect(tidy(firstHtml5.code, html5Opts)).toEqual({
            code: expectedHtml5,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // 在 xhtml 风格下同样单遍幂等，且 void 标签与非 void 标签互不干扰。
        const xhtmlOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/self-closing-end-tag': 'on',
                'lint/misplaced-self-closing-tag': 'on',
                'lint/invalid-self-closing-tag': 'on',
                'style/void-tag-style': ['on', { style: 'xhtml' }],
            },
        };
        const xhtmlInput = '<b>a</b/><small>b<small/><span id="x" /><BR>';
        const xhtmlExpected = '<b>a</b><small>b</small><span id="x"></span><br />';
        expect(tidyIdempotently(xhtmlInput, xhtmlOpts)).toBe(xhtmlExpected);

        // tidyAst() 与 tidy() 在 AST 阶段规则组合下产出一致且单遍幂等。
        const astOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/misplaced-self-closing-tag': 'on',
                'lint/invalid-self-closing-tag': 'on',
                'style/void-tag-style': 'on',
            },
        };
        const astInput = '<small>甲<small/><div style="clear:both" /><br/>';
        const astExpected = '<small>甲</small><div style="clear:both"></div><br>';
        expect(tidyIdempotently(astInput, astOpts)).toBe(astExpected);

        const root = Parser.parse(astInput);
        const astFirst = tidyAst(root, astOpts);
        expect(astFirst).toEqual({
            code: astExpected,
            changed: true,
            appliedRules: [
                'lint/misplaced-self-closing-tag',
                'lint/invalid-self-closing-tag',
                'style/void-tag-style',
            ],
            warnings: [],
        });
        expect(tidyAst(root, astOpts)).toEqual({
            code: astExpected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // 无属性带空格的闭合笔误与无效自闭合/冗余标题加粗联动，单遍收敛且不落空。
        expect(
            tidyIdempotently('== <small>副标题<small /> ==\n== <b>粗体<b /> ==', {
                categories: { style: 'on', lint: 'off', hygiene: 'off' },
                rules: {
                    'lint/misplaced-self-closing-tag': 'on',
                    'lint/invalid-self-closing-tag': 'on',
                    'hygiene/redundant-heading-bold': 'on',
                },
            }),
        ).toBe('== <small>副标题</small> ==\n== 粗体 ==');
    });

    it('preserves space-indented blank lines around headings when combining style/trailing-whitespace and style/heading-blank-lines', () => {
        const opts: TidyOptions = {
            rules: {
                'style/heading-blank-lines': [
                    'on',
                    { before: 1, after: 1, allowConsecutive: false },
                ],
            },
        };

        expect(tidyIdempotently('== 一级 ==\n   \n=== 二级 ===\n   \n正文', opts)).toBe(
            '== 一级 ==\n   \n=== 二级 ===\n   \n正文',
        );
        expect(tidyIdempotently(' pre\n   \n== 标题 ==\n正文', opts)).toBe(
            ' pre\n   \n== 标题 ==\n\n正文',
        );
    });

    it('chains lint/redirect-link-text, style/trailing-categories, style/redirect-syntax, style/behavior-switch and style/trailing-whitespace idempotently', () => {
        const fullOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/redirect-link-text': 'on',
                'style/redirect-syntax': 'on',
                'style/behavior-switch': 'on',
                'style/trailing-categories': 'on',
            },
        };

        const input = '#重定向:  [[目标|说明]]\n[[Category:甲]]\n__静态重定向__  ';
        const expected = '#REDIRECT [[目标]]\n__STATICREDIRECT__\n\n[[Category:甲]]';
        const first = tidy(input, fullOpts);
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: [
                'lint/redirect-link-text',
                'style/trailing-categories',
                'style/redirect-syntax',
                'style/behavior-switch',
                'style/trailing-whitespace',
            ],
            warnings: [],
        });
        expect(tidy(first.code, fullOpts)).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // 跨行前缀尾随空白由 style/redirect-syntax 先行收口，不误触发 style/trailing-whitespace。
        const wsOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            rules: {
                'style/redirect-syntax': 'on',
            },
        };
        const multilinePrefix = tidy('#重定向  \n[[目标]]', wsOpts);
        expect(multilinePrefix).toEqual({
            code: '#REDIRECT [[目标]]',
            changed: true,
            appliedRules: ['style/redirect-syntax'],
            warnings: [],
        });
        expect(tidy(multilinePrefix.code, wsOpts)).toEqual({
            code: '#REDIRECT [[目标]]',
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        // tidy() 与 tidyAst() 在启用 style/redirect-syntax 时的 AST 阶段行为完全一致。
        const astOpts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'on', lint: 'off', hygiene: 'off' },
            rules: {
                'style/redirect-syntax': 'on',
                'style/behavior-switch': 'on',
            },
        };
        const astInput = '#重定向:[[目标]]\n__静态重定向__  ';
        const astExpected = '#REDIRECT [[目标]]\n__STATICREDIRECT__';
        expect(tidyIdempotently(astInput, astOpts)).toBe(astExpected);

        const root = Parser.parse(astInput);
        expect(tidyAst(root, astOpts)).toEqual({
            code: astExpected,
            changed: true,
            appliedRules: [
                'style/redirect-syntax',
                'style/behavior-switch',
                'style/trailing-whitespace',
            ],
            warnings: [],
        });
        expect(tidyAst(root, astOpts)).toEqual({
            code: astExpected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('chains lint/closing-void-tag, lint/self-closing-end-tag and style/void-tag-style idempotently', () => {
        const opts: TidyOptions = {
            parserConfig: Parser.getConfig(),
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'lint/closing-void-tag': 'on',
                'lint/self-closing-end-tag': 'on',
                'style/void-tag-style': ['on', { style: 'html5' }],
            },
        };

        const input = '<b>甲</b/></br>乙</BR/>丙</hr/>丁</wbr>';
        const expected = '<b>甲</b><br>乙<br>丙<hr>丁<wbr>';

        const first = tidy(input, opts);
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: [
                'lint/closing-void-tag',
                'lint/self-closing-end-tag',
                'style/void-tag-style',
            ],
            warnings: [],
        });
        expect(tidy(first.code, opts)).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
