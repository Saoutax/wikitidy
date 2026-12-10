import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { duplicateImageOption } from '../../../src/rules/hygiene/duplicate-image-option.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(duplicateImageOption, {
    valid: [
        // 正常无重复的文件嵌入。
        '[[File:Example.png]]',
        '[[File:Example.png|thumb|right|200px|alt=示例图|说明]]',
        '[[File:Example.png|frameless|border|center|upright=1.2|link=示例]]',
        '[[File:Example.svg|200px|lang=zh|说明]]',
        '[[File:Example.pdf|200px|page=2|说明]]',
        '[[File:Example.png|thumb=Alt.png|right|说明]]',

        // 图注（caption）与未知/无效参数（invalid）不参与去重。
        '[[File:Example.png|说明1|说明2]]',
        '[[File:Example.png|重复说明|重复说明]]',
        '[[File:Example.png|unknownopt|unknownopt]]',
        '<gallery>\nFile:Example.png|thumb|thumb|说明\n</gallery>',
        '<gallery>\nFile:Example.png|200px|200px|说明\n</gallery>',

        // 同名但取值不同的冲突选项：绝不擅自二选一（含三项局部重复）。
        '[[File:Example.png|100px|200px]]',
        '[[File:Example.png|200px|100px|200px]]',
        '[[File:Example.png|200px|0200px]]',
        '[[File:Example.png|200px|200xpx]]',
        '[[File:Example.png|alt=a|alt=b]]',
        '[[File:Example.png|alt=a|alt=b|alt=a]]',
        '[[File:Example.png|alt=|alt=a]]',
        '[[File:Example.png|link=A|link=B]]',
        '[[File:Example.png|link=Foo_bar|link=Foo bar]]',
        '[[File:Example.png|link=|link=A]]',
        '[[File:Example.png|class=a|class=b]]',
        '[[File:Example.png|class=a b|class=a  b]]',
        '[[File:Example.png|upright|upright=0.75]]',
        '[[File:Example.png|upright=1.0|upright=1]]',
        '[[File:Example.png|thumb=A.png|thumb=B.png]]',
        '[[File:Example.pdf|page=1|page=2]]',
        '[[File:Example.svg|lang=zh|lang=en]]',

        // 互斥选项组冲突（框架、水平对齐、垂直对齐）：含局部重复亦整组跳过。
        '[[File:Example.png|thumb|frame]]',
        '[[File:Example.png|thumb|frame|thumb]]',
        '[[File:Example.png|thumb|frameless|thumb]]',
        '[[File:Example.png|thumb|thumb=Alt.png|thumb]]',
        '[[File:Example.png|left|right]]',
        '[[File:Example.png|left|right|left]]',
        '[[File:Example.png|center|none|center]]',
        '[[File:Example.png|top|bottom]]',
        '[[File:Example.png|top|bottom|top]]',
        '[[File:Example.png|middle|baseline|middle]]',

        // 尾随多余 px 的畸形宽度参数跳过（留给 lint 规则处理）。
        '[[File:Example.png|200pxpx|200pxpx]]',
        '[[File:Example.png|200pxpx|200px]]',

        // 带值参数含模板、魔术字、参数、HTML 注释、嵌入控制标签或非纯文本节点时跳过。
        '[[File:Example.png|alt={{T}}|alt={{T}}]]',
        '[[File:Example.png|alt={{PAGENAME}}|alt={{PAGENAME}}]]',
        '[[File:Example.png|alt={{{1}}}|alt={{{1}}}]]',
        '[[File:Example.png|alt=a<!-- c -->|alt=a<!-- c -->]]',
        '[[File:Example.png|alt=a<!-- c -->|alt=a]]',
        '[[File:Example.png|alt=a<includeonly>b</includeonly>|alt=a<includeonly>b</includeonly>]]',
        '[[File:Example.png|alt=a<noinclude>b</noinclude>|alt=a<noinclude>b</noinclude>]]',
        '[[File:Example.png|alt=a<onlyinclude>b</onlyinclude>|alt=a<onlyinclude>b</onlyinclude>]]',
        '[[File:Example.png|alt=<nowiki>a</nowiki>|alt=<nowiki>a</nowiki>]]',
        "[[File:Example.png|alt=''a''|alt=''a'']]",
        '[[File:Example.png|200<!-- c -->px|200px]]',
        '[[File:Example.png|{{width}}px|{{width}}px]]',
        '[[File:Example.png|{{{w}}}px|{{{w}}}px]]',
        '[[File:Example.png|200<includeonly>0</includeonly>px|200px]]',
        '[[File:Example.png|link={{Target}}|link={{Target}}]]',
        '[[File:Example.png|link=Foo<!-- c -->|link=Foo]]',
        '[[File:Example.png|class={{Cls}}|class={{Cls}}]]',

        // 重复选项首次与末次出现之间夹杂含模板、魔术字、参数或嵌入控制标签的兄弟参数时跳过。
        '[[File:Example.png|200px|{{Size}}|200px]]',
        '[[File:Example.png|200px|{{{size|}}}|200px]]',
        '[[File:Example.png|200px|{{PAGENAME}}|200px]]',
        '[[File:Example.png|thumb|<includeonly>frame</includeonly>|thumb]]',
        '[[File:Example.png|thumb|<noinclude>left</noinclude>|thumb]]',
        '[[File:Example.png|right|<onlyinclude>left</onlyinclude>|right]]',
        '[[File:Example.png|200px|alt={{T}}|200px]]',

        // 普通内部链接与分类链接不受影响。
        '[[Example|thumb|thumb]]',
        '[[Category:Example|thumb|thumb]]',

        // 受保护上下文：绝不修改。
        '<nowiki>[[File:Example.png|thumb|thumb]]</nowiki>',
        '<pre>[[File:Example.png|thumb|thumb]]</pre>',
        '<pre format="wikitext">[[File:Example.png|thumb|thumb]]</pre>',
        '<syntaxhighlight lang="wikitext">[[File:Example.png|thumb|thumb]]</syntaxhighlight>',
        '<poem>[[File:Example.png|thumb|thumb]]</poem>',
        '<math>[[File:Example.png|thumb|thumb]]</math>',
        '<!-- [[File:Example.png|thumb|thumb]] -->',
    ],
    invalid: [
        // 无值重复选项。
        {
            input: '[[File:Example.png|thumb|thumb]]',
            output: '[[File:Example.png|thumb]]',
        },
        {
            input: '[[File:Example.png|right|right|说明]]',
            output: '[[File:Example.png|right|说明]]',
        },
        {
            input: '[[File:Example.png|frameless|border|frameless]]',
            output: '[[File:Example.png|frameless|border]]',
        },
        {
            input: '[[File:Example.png|border|border]]',
            output: '[[File:Example.png|border]]',
        },
        {
            input: '[[File:Example.png|upright|upright]]',
            output: '[[File:Example.png|upright]]',
        },
        {
            input: '[[File:Example.png|middle|middle]]',
            output: '[[File:Example.png|middle]]',
        },
        {
            input: '[[File:Example.png|thumb|thumb|thumb]]',
            output: '[[File:Example.png|thumb]]',
        },

        // 带值重复选项（宽度、缩放、替代文本、链接、类、自定义缩略图、页码、语言）。
        {
            input: '[[File:Example.png|200px|200px]]',
            output: '[[File:Example.png|200px]]',
        },
        {
            input: '[[File:Example.png|200x100px|200x100px]]',
            output: '[[File:Example.png|200x100px]]',
        },
        {
            input: '[[File:Example.png|x100px|x100px]]',
            output: '[[File:Example.png|x100px]]',
        },
        {
            input: '[[File:Example.png|200 px|200px]]',
            output: '[[File:Example.png|200 px]]',
        },
        {
            input: '[[File:Example.png| 200px |200px]]',
            output: '[[File:Example.png| 200px ]]',
        },
        {
            input: '[[File:Example.png|upright=1.5|upright=1.5]]',
            output: '[[File:Example.png|upright=1.5]]',
        },
        {
            input: '[[File:Example.png|upright=1.5|upright 1.5]]',
            output: '[[File:Example.png|upright=1.5]]',
        },
        {
            input: '[[File:Example.png|alt=示例文本|alt=示例文本]]',
            output: '[[File:Example.png|alt=示例文本]]',
        },
        {
            input: '[[File:Example.png|alt=示例文本|alt= 示例文本 ]]',
            output: '[[File:Example.png|alt=示例文本]]',
        },
        {
            input: '[[File:Example.png|alt=|alt=]]',
            output: '[[File:Example.png|alt=]]',
        },
        {
            input: '[[File:Example.png|link=示例页面|link=示例页面]]',
            output: '[[File:Example.png|link=示例页面]]',
        },
        {
            input: '[[File:Example.png|link=https://example.com|link=https://example.com]]',
            output: '[[File:Example.png|link=https://example.com]]',
        },
        {
            input: '[[File:Example.png|link=|link=]]',
            output: '[[File:Example.png|link=]]',
        },
        {
            input: '[[File:Example.png|class=foo bar|class=foo bar]]',
            output: '[[File:Example.png|class=foo bar]]',
        },
        {
            input: '[[File:Example.png|thumb=Alt.png|thumbnail=Alt.png]]',
            output: '[[File:Example.png|thumb=Alt.png]]',
        },
        {
            input: '[[File:Example.pdf|page=2|page=2]]',
            output: '[[File:Example.pdf|page=2]]',
        },
        {
            input: '[[File:Example.svg|lang=zh|lang=zh]]',
            output: '[[File:Example.svg|lang=zh]]',
        },

        // 同义别名（依赖当前 Parser.config 动态识别，保留首次出现写法）。
        {
            input: '[[File:Example.png|thumbnail|thumb]]',
            output: '[[File:Example.png|thumbnail]]',
        },
        {
            input: '[[File:Example.png|thumb|缩略图]]',
            output: '[[File:Example.png|thumb]]',
        },
        {
            input: '[[File:Example.png|frame|framed|enframed]]',
            output: '[[File:Example.png|frame]]',
        },
        {
            input: '[[File:Example.png|center|centre]]',
            output: '[[File:Example.png|center]]',
        },
        {
            input: '[[File:Example.png|200px|200像素]]',
            output: '[[File:Example.png|200px]]',
        },
        {
            input: '[[File:Example.png|alt=说明|替代=说明]]',
            output: '[[File:Example.png|alt=说明]]',
        },

        // 同一文件内多组重复选项同时清理；存在冲突的组被跳过但无冲突的组仍正常去重。
        {
            input: '[[File:Example.png|thumb|right|200px|thumb|200px|right|说明]]',
            output: '[[File:Example.png|thumb|right|200px|说明]]',
        },
        {
            input: '[[File:Example.png|left|right|200px|200px]]',
            output: '[[File:Example.png|left|right|200px]]',
        },

        // 重复区间之外存在动态图注时仍正常去重；保留多行格式、支持嵌套与模板参数内文件。
        {
            input: '[[File:Example.png|thumb|thumb|说明 {{cite}}]]',
            output: '[[File:Example.png|thumb|说明 {{cite}}]]',
        },
        {
            input: '[[File:Example.png|thumb\n|thumb\n|说明\n]]',
            output: '[[File:Example.png|thumb\n|说明\n]]',
        },
        {
            input: '[[File:Outer.png|thumb|thumb|内含 [[File:Inner.png|200px|200px]]]]',
            output: '[[File:Outer.png|thumb|内含 [[File:Inner.png|200px]]]]',
        },
        {
            input: '{{Infobox|image=[[File:Example.png|thumb|thumb]]}}',
            output: '{{Infobox|image=[[File:Example.png|thumb]]}}',
        },

        // `<gallery>` 中的 `gallery-image` 合法选项去重。
        {
            input: '<gallery>\nFile:Example.png|alt=说明|alt=说明|link=首页|link=首页|图注\n</gallery>',
            output: '<gallery>\nFile:Example.png|alt=说明|link=首页|图注\n</gallery>',
        },
        {
            input: '<gallery>\nFile:Example.png|class=foo|class=foo|图注\n</gallery>',
            output: '<gallery>\nFile:Example.png|class=foo|图注\n</gallery>',
        },

        // `<imagemap>` 中的 `imagemap-image` 选项去重。
        {
            input: '<imagemap>\nFile:Example.png|thumb|200px|thumb|200px|说明\ndefault [[首页]]\n</imagemap>',
            output: '<imagemap>\nFile:Example.png|thumb|200px|说明\ndefault [[首页]]\n</imagemap>',
        },
    ],
});

describe('hygiene/duplicate-image-option site config independence', () => {
    it('dynamically recognizes custom image option aliases via global Parser.config', () => {
        const previousConfig = Parser.config;
        const baseConfig = Parser.getConfig();
        const customConfig = {
            ...baseConfig,
            img: {
                ...baseConfig.img,
                miniature: 'thumbnail',
                $1pts: 'width',
            },
        };

        try {
            Parser.config = customConfig;
            const options = {
                categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
                rules: { 'hygiene/duplicate-image-option': 'on' } as const,
            };

            const first = tidy('[[File:Example.png|miniature|thumb|200pts|200px]]', options);
            expect(first).toEqual({
                code: '[[File:Example.png|miniature|200pts]]',
                changed: true,
                appliedRules: ['hygiene/duplicate-image-option'],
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
            img: {
                ...baseConfig.img,
                vignette: 'thumbnail',
                droite: 'right',
            },
        };

        const options = {
            categories: { style: 'off', lint: 'off', hygiene: 'off' } as const,
            rules: { 'hygiene/duplicate-image-option': 'on' } as const,
        };

        const root = Parser.parse(
            '[[File:Example.png|vignette|thumb|droite|right]]',
            false,
            undefined,
            customConfig,
        );
        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: '[[File:Example.png|vignette|droite]]',
            changed: true,
            appliedRules: ['hygiene/duplicate-image-option'],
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

    it('is disabled by default under zero config and enabled when hygiene category is on', () => {
        const input = '[[File:Example.png|thumb|thumb]]';

        const zeroConfig = tidy(input);
        expect(zeroConfig).toEqual({
            code: input,
            changed: false,
            appliedRules: [],
            warnings: [],
        });

        const hygieneOn = tidy(input, { categories: { hygiene: 'on' } });
        expect(hygieneOn).toEqual({
            code: '[[File:Example.png|thumb]]',
            changed: true,
            appliedRules: ['hygiene/duplicate-image-option'],
            warnings: [],
        });
    });
});
