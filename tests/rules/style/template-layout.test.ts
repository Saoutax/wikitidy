import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { createTidier, tidy, tidyAst, type TidyOptions } from '../../../src/index.js';
import {
    templateLayout,
    type TemplateLayoutOptions,
} from '../../../src/rules/style/template-layout.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

const runLayout = (input: string, options?: TemplateLayoutOptions): ReturnType<typeof tidy> => {
    const config: TidyOptions = {
        categories: { style: 'off', lint: 'off', hygiene: 'off' },
        rules: {
            'style/template-layout': options === undefined ? 'on' : ['on', options],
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

runRuleTests(templateLayout, {
    valid: [
        // 零参数与少于默认阈值（6 个参数）的模板均保持原样
        '{{Example}}',
        '{{Example|a=1|b=2|c=3|d=4|e=5}}',
        // 未达阈值且原本已是多行：仍保持原样
        '{{Example\n|a=1\n|bc=2\n}}',
        // 已满足默认阈值与 spaced 格式的模板
        '{{Example\n|a = 1\n|b = 2\n|c = 3\n|d = 4\n|e = 5\n|f = 6\n}}',
        // 已满足 aligned 格式的模板
        {
            input: '{{Example\n|a  = 1\n|bc = 2\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // 已满足 compact 格式的模板
        {
            input: '{{Example\n|a=1\n|bc=2\n}}',
            options: { minParams: 2, style: 'compact' },
        },
        // 空键名命名参数未达阈值或已满足 compact 格式时保留 `=` 号
        '{{Example|=1|ab=2}}',
        {
            input: '{{Example\n|=1\n|ab=2\n}}',
            options: { minParams: 2, style: 'compact' },
        },
        // 默认（allowAnonymous: false）遇到含普通匿名参数的模板跳过
        {
            input: '{{Example|foo|a=1|b=2}}',
            options: { minParams: 2 },
        },
        // 默认跳过含空占位匿名参数（||）的模板
        {
            input: '{{Example|a=1||b=2}}',
            options: { minParams: 2 },
        },
        // 黑白名单未命中或被排除
        {
            input: '{{Other|a=1|b=2}}',
            options: { minParams: 2, include: ['Example'] },
        },
        {
            input: '{{Example|a=1|b=2}}',
            options: { minParams: 2, exclude: ['Example'] },
        },
        // 魔术字与解析器函数（含 #invoke）一律跳过
        {
            input: '{{#invoke:Mod|fn|a=1|b=2}}',
            options: { minParams: 2 },
        },
        {
            input: '{{#switch:x|a=1|b=2|c=3}}',
            options: { minParams: 2 },
        },
        {
            input: '{{#if:1|a=1|b=2}}',
            options: { minParams: 2 },
        },
        // 含多行键名的模板保守跳过
        {
            input: '{{Example|a\nb=1|c=2}}',
            options: { minParams: 2 },
        },
        // 自定义分隔符：空键名（如行首 :: 缩进）与跨行键名不误识别为键值对，未开启 allowAnonymous 时跳过
        {
            input: '{{Example|::缩进内容|a::1}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        {
            input: '{{Example|line1\nline2::1|a::2}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        // 自定义分隔符：嵌套在文件/链接/子模板/注释/nowiki 内的 :: 不误识别
        {
            input: '{{Example|[[File:a::b.png]]|a::1}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        {
            input: '{{Example|[[Page#a::b|显示]]|a::1}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        {
            input: '{{Example|{{Inner|x::y}}|a::1}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        {
            input: '{{Example|<!-- a::b -->|a::1}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        {
            input: '{{Example|<nowiki>a::b</nowiki>|a::1}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        // 受保护内容上下文一律跳过
        {
            input: '<nowiki>{{Example|a=1|b=2}}</nowiki>',
            options: { minParams: 2 },
        },
        {
            input: '<pre>{{Example|a=1|b=2}}</pre>',
            options: { minParams: 2 },
        },
        {
            input: '<syntaxhighlight lang="wikitext">{{Example|a=1|b=2}}</syntaxhighlight>',
            options: { minParams: 2 },
        },
        {
            input: '<poem>{{Example|a=1|b=2}}</poem>',
            options: { minParams: 2 },
        },
        {
            input: '<math>{{Example|a=1|b=2}}</math>',
            options: { minParams: 2 },
        },
        {
            input: '<!-- {{Example|a=1|b=2}} -->',
            options: { minParams: 2 },
        },
        // 逐行解析扩展标签内部跳过
        {
            input: '<gallery>\nFile:A.jpg|{{Example|a=1|b=2}}\n</gallery>',
            options: { minParams: 2 },
        },
        {
            input: '<imagemap>\nImage:A.jpg|{{Example|a=1|b=2}}\n</imagemap>',
            options: { minParams: 2 },
        },
        {
            input: '<charinsert>{{Example|a=1|b=2}}</charinsert>',
            options: { minParams: 2 },
        },
        {
            input: '<inputbox>\ndefault={{Example|a=1|b=2}}\n</inputbox>',
            options: { minParams: 2 },
        },
        // 单行/属性/键名元容器内部跳过
        {
            input: '== {{Example|a=1|b=2}} ==',
            options: { minParams: 2 },
        },
        {
            input: '[[{{Example|a=1|b=2}}|显示]]',
            options: { minParams: 2 },
        },
        {
            input: '[https://example.com/{{Example|a=1|b=2}} 链接]',
            options: { minParams: 2 },
        },
        {
            input: '<div class="{{Example|a=1|b=2}}">内容</div>',
            options: { minParams: 2 },
        },
        {
            input: '{| class="{{Example|a=1|b=2}}"\n|-\n| x\n|}',
            options: { minParams: 2 },
        },
        // 作为外层模板名或参数键名嵌套的模板跳过
        {
            input: '{{{{NameTpl|a=1|b=2}}|x=1}}',
            options: { minParams: 2 },
        },
        {
            input: '{{Outer|{{KeyTpl|a=1|b=2}}=1}}',
            options: { minParams: 2 },
        },
        // 模板内含未转义表格（| 触发隐式匿名参数），默认 allowAnonymous: false 时安全跳过
        {
            input: '{{Infobox|a=1|table=\n{|\n|-\n| 单元格\n|}\n}}',
            options: { minParams: 2 },
        },
    ],
    invalid: [
        // 默认阈值 6 个参数 + 默认 spaced 格式
        {
            input: '{{Example|a=1|b=2|c=3|d=4|e=5|f=6}}',
            output: '{{Example\n|a = 1\n|b = 2\n|c = 3\n|d = 4\n|e = 5\n|f = 6\n}}',
        },
        // 默认 spaced：清理杂乱空格、多行与多余空行
        {
            input: '{{Example   |  a  =  1  |bc=2   }}',
            output: '{{Example\n|a = 1\n|bc = 2\n}}',
            options: { minParams: 2 },
        },
        // aligned 模式：ASCII 键名对齐
        {
            input: '{{Example|a=1|bc=2|defg=3}}',
            output: '{{Example\n|a    = 1\n|bc   = 2\n|defg = 3\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // aligned 模式：默认 east-asian 视觉列宽（名称 4 列、name 4 列、a 1 列）
        {
            input: '{{Infobox|名称=测试|name=test|a=1}}',
            output: '{{Infobox\n|名称 = 测试\n|name = test\n|a    = 1\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // aligned 模式：code-point 口径（名称 2 码点、name 4 码点、a 1 码点）
        {
            input: '{{Infobox|名称=测试|name=test|b=2}}',
            output: '{{Infobox\n|名称   = 测试\n|name = test\n|b    = 2\n}}',
            options: { minParams: 2, style: 'aligned', keyWidthMode: 'code-point' },
        },
        // compact 模式：分隔符两侧默认无空格
        {
            input: '{{Example | a = 1 | bc = 2 }}',
            output: '{{Example\n|a=1\n|bc=2\n}}',
            options: { minParams: 2, style: 'compact' },
        },
        // 空值默认不保留分隔符后尾随空格
        {
            input: '{{Example|a=   |bc=2}}',
            output: '{{Example\n|a =\n|bc = 2\n}}',
            options: { minParams: 2 },
        },
        // 空值开启 trailingSpaceOnEmptyValue 保留尾随空格
        {
            input: '{{Example|a=|bc=2}}',
            output: '{{Example\n|a  = \n|bc = 2\n}}',
            options: { minParams: 2, style: 'aligned', trailingSpaceOnEmptyValue: true },
        },
        // 细粒度开关：pipeIndent + spaceAfterPipe + spaceBeforeSeparator + spaceAfterSeparator + closingNewline: false
        {
            input: '{{Example|a=1|bc=2}}',
            output: '{{Example\n  | a   =  1\n  | bc  =  2}}',
            options: {
                minParams: 2,
                style: 'aligned',
                pipeIndent: 2,
                spaceAfterPipe: true,
                spaceBeforeSeparator: 2,
                spaceAfterSeparator: 2,
                closingNewline: false,
            },
        },
        // 4 空格缩进
        {
            input: '{{Example|a=1|b=2}}',
            output: '{{Example\n    |a = 1\n    |b = 2\n}}',
            options: { minParams: 2, pipeIndent: 4 },
        },
        // compact 预设上单独覆写 spaceAfterSeparator
        {
            input: '{{Example|a=1|b=2|c=3}}',
            output: '{{Example\n|a= 1\n|b= 2\n|c= 3\n}}',
            options: { minParams: 2, style: 'compact', spaceAfterSeparator: 1 },
        },
        // 保留换行起始参数值的前导换行（不破坏行首列表/定义列表/标题等块级语法）
        {
            input: '{{Infobox|a=1|list=  \n* 项1\n* 项2|defs=\n; 术语\n: 定义|sec=\n== 节 ==\n}}',
            output: '{{Infobox\n|a    = 1\n|list =\n* 项1\n* 项2\n|defs =\n; 术语\n: 定义\n|sec  =\n== 节 ==\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // 使用 {{!}} 转义后的表格正常排版并保留前导换行
        {
            input: '{{Infobox|a=1|table=\n{{{!}}\n{{!}}-\n{{!}} 单元格\n{{!}}}\n}}',
            output: '{{Infobox\n|a     = 1\n|table =\n{{{!}}\n{{!}}-\n{{!}} 单元格\n{{!}}}\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // 模板名后有杂乱空格、制表符与多个空行时一并收口
        {
            input: '{{Example \t \n\n  |a=1 \n\n |b=2 \t\n\n}}',
            output: '{{Example\n|a = 1\n|b = 2\n}}',
            options: { minParams: 2 },
        },
        // 动态参数键名（如 {{{k}}}）正常排版
        {
            input: '{{Example|{{{k}}}=1|long=2}}',
            output: '{{Example\n|{{{k}}} = 1\n|long    = 2\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // aligned 模式搭配 spaceBeforeSeparator: 0（最长键名紧贴 =）
        {
            input: '{{Example|a=1|long=2}}',
            output: '{{Example\n|a   = 1\n|long= 2\n}}',
            options: { minParams: 2, style: 'aligned', spaceBeforeSeparator: 0 },
        },
        // closingNewline: false 配合末参为空值
        {
            input: '{{Example|a=1|b=}}',
            output: '{{Example\n|a = 1\n|b =}}',
            options: { minParams: 2, closingNewline: false },
        },
        // 自定义分隔符空值开启 trailingSpaceOnEmptyValue
        {
            input: '{{Custom|a::|bc::2}}',
            output: '{{Custom\n|a  :: \n|bc :: 2\n}}',
            options: {
                minParams: 2,
                style: 'aligned',
                customSeparators: ['::'],
                trailingSpaceOnEmptyValue: true,
            },
        },
        // 自定义分隔符中英日韩全角键名混排对齐
        {
            input: '{{Custom|名前::甲|name::Alpha|Ａ::全角|a::1}}',
            output: '{{Custom\n|名前 :: 甲\n|name :: Alpha\n|Ａ   :: 全角\n|a    :: 1\n}}',
            options: { minParams: 2, style: 'aligned', customSeparators: ['::'] },
        },
        // 文件缩略图说明中的模板可正常排版
        {
            input: '[[File:A.jpg|thumb|{{Cite|a=1|b=2}}]]',
            output: '[[File:A.jpg|thumb|{{Cite\n|a = 1\n|b = 2\n}}]]',
            options: { minParams: 2 },
        },
        // minParams: 1 单参数模板触发
        {
            input: '{{Single|a=1}}',
            output: '{{Single\n|a = 1\n}}',
            options: { minParams: 1 },
        },
        // 匿名参数末节点为非文本节点（[[Link]]）
        {
            input: '{{Anon|[[Link1]]|[[Link2]]}}',
            output: '{{Anon\n|[[Link1]]\n|[[Link2]]\n}}',
            options: { minParams: 2, allowAnonymous: true },
        },
        // 自定义分隔符：键名带后置注释、值前后带注释
        {
            input: '{{Custom|a<!-- k -->::  <!-- v1 -->1<!-- v2 -->|bc::2}}',
            output: '{{Custom\n|a<!-- k --> :: <!-- v1 -->1<!-- v2 -->\n|bc :: 2\n}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        // 自定义分隔符：跨行键名在 allowAnonymous: true 下归类为普通匿名参数原样独占一行
        {
            input: '{{Custom|line1\nline2::1|a::2}}',
            output: '{{Custom\n|line1\nline2::1\n|a :: 2\n}}',
            options: { minParams: 2, customSeparators: ['::'], allowAnonymous: true },
        },
        // 全空值模板在 aligned + spaceAfterPipe 下正确对齐且不留尾随空格
        {
            input: '{{Empty|a=|long=   }}',
            output: '{{Empty\n| a    =\n| long =\n}}',
            options: { minParams: 2, style: 'aligned', spaceAfterPipe: true },
        },
        // 三层嵌套：中层被 exclude 排除时仍会继续递归排版内层模板
        {
            input: '{{Outer|a=1|mid={{Skip|x=1|in={{Inner|p=1|qq=2}}}}}}',
            output: '{{Outer\n|a   = 1\n|mid = {{Skip|x=1|in={{Inner\n  |p  = 1\n  |qq = 2\n  }}}}\n}}',
            options: { minParams: 2, style: 'aligned', exclude: ['Skip'] },
        },
        // 嵌套模板各自应用不同的 templateCustomSeparators
        {
            input: '{{Outer|a::1|child={{Inner|x->1|yy=2}}}}',
            output: '{{Outer\n|a     :: 1\n|child = {{Inner\n  |x  -> 1\n  |yy = 2\n  }}\n}}',
            options: {
                minParams: 2,
                style: 'aligned',
                templateCustomSeparators: {
                    Outer: ['::'],
                    Inner: ['->'],
                },
            },
        },
        // HTML 注释在模板名、键前、键后、值前、值后均完整保留
        {
            input: '{{Example<!-- t -->|<!-- k1 -->a=1|b<!-- k2 -->=<!-- v1 -->2<!-- v2 -->}}',
            output: '{{Example<!-- t -->\n|<!-- k1 -->a = 1\n|b<!-- k2 --> = <!-- v1 -->2<!-- v2 -->\n}}',
            options: { minParams: 2 },
        },
        // 空键名（|=1）与常规键名对齐
        {
            input: '{{Example|=1|ab=2}}',
            output: '{{Example\n|   = 1\n|ab = 2\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // 空键名命名参数在 compact 及去空选项下保留 `=` 号，不退化为匿名参数
        {
            input: '{{Example| =1|ab=2}}',
            output: '{{Example\n|=1\n|ab=2\n}}',
            options: { minParams: 2, style: 'compact' },
        },
        {
            input: '{{Example| =1|ab=2}}',
            output: '{{Example\n|= 1\n|ab= 2\n}}',
            options: { minParams: 2, spaceBeforeSeparator: 0, spaceAfterPipe: false },
        },
        {
            input: '{{Example| =1| =2}}',
            output: '{{Example\n|= 1\n|= 2\n}}',
            options: { minParams: 2, style: 'aligned', spaceBeforeSeparator: 0 },
        },
        // 重复参数名正常排版不删除
        {
            input: '{{Example|a=1|a=2}}',
            output: '{{Example\n|a = 1\n|a = 2\n}}',
            options: { minParams: 2 },
        },
        // 带 subst:/safesubst: 修饰符与跨命名空间模板
        {
            input: '{{subst:Example|a=1|b=2}}',
            output: '{{subst:Example\n|a = 1\n|b = 2\n}}',
            options: { minParams: 2, include: ['example'] },
        },
        {
            input: '{{:Main Page|a=1|b=2}}',
            output: '{{:Main Page\n|a = 1\n|b = 2\n}}',
            options: { minParams: 2, include: [':Main_Page'] },
        },
        // 自定义分隔符 :: 单独使用（spaced 与 aligned）
        {
            input: '{{Custom|a::1|bc::2}}',
            output: '{{Custom\n|a  :: 1\n|bc :: 2\n}}',
            options: { minParams: 2, style: 'aligned', customSeparators: ['::'] },
        },
        // 原生 = 与自定义分隔符 :: 同模板混用并统一对齐
        {
            input: '{{Mixed|a=1|long::2|中文=3|xy::4}}',
            output: '{{Mixed\n|a    = 1\n|long :: 2\n|中文 = 3\n|xy   :: 4\n}}',
            options: { minParams: 2, style: 'aligned', customSeparators: ['::'] },
        },
        // 同偏移优先匹配更长的自定义分隔符（[':', '::'] 命中 '::' 而非 ':'）
        {
            input: '{{Custom|a::1|bc:2}}',
            output: '{{Custom\n|a  :: 1\n|bc : 2\n}}',
            options: { minParams: 2, style: 'aligned', customSeparators: [':', '::'] },
        },
        // 自定义分隔符：值含后续子节点（链接/注释）、多个 :: 仅拆首个、空值与换行起始值
        {
            input: '{{Custom|a::[[Link]]|b::x::y|c::   |d::  \n* 项1}}',
            output: '{{Custom\n|a :: [[Link]]\n|b :: x::y\n|c ::\n|d ::\n* 项1\n}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        // 自定义分隔符：键名带前置注释
        {
            input: '{{Custom|<!-- c -->a::1|bc::2}}',
            output: '{{Custom\n|<!-- c -->a :: 1\n|bc :: 2\n}}',
            options: { minParams: 2, customSeparators: ['::'] },
        },
        // allowAnonymous: true 排版纯匿名参数与混合参数（保留匿名参数内部空白）
        {
            input: '{{Anon|foo |bar|a=1|long=2}}',
            output: '{{Anon\n|foo \n|bar\n|a    = 1\n|long = 2\n}}',
            options: { minParams: 2, style: 'aligned', allowAnonymous: true },
        },
        // allowAnonymous: true 保留空占位参数 ||
        {
            input: '{{Anon|a||b}}',
            output: '{{Anon\n|a\n|\n|b\n}}',
            options: { minParams: 2, allowAnonymous: true },
        },
        // allowAnonymous: true + 匿名参数 + :: + = 混用 + pipeIndent + closingNewline: false
        {
            input: '{{Mix|plain|a=1|bc::2|tail}}',
            output: '{{Mix\n  |plain\n  |a  = 1\n  |bc :: 2\n  |tail}}',
            options: {
                minParams: 2,
                style: 'aligned',
                customSeparators: ['::'],
                allowAnonymous: true,
                pipeIndent: 2,
                closingNewline: false,
            },
        },
        // 允许上下文（<ref>、表格单元格、列表项）中的模板可正常排版
        {
            input: '正文<ref>{{Cite|a=1|b=2}}</ref>\n{|\n|-\n| {{Cell|x=1|yy=2}}\n|}\n* {{Item|m=1|n=2}}',
            output: '正文<ref>{{Cite\n|a = 1\n|b = 2\n}}</ref>\n{|\n|-\n| {{Cell\n|x  = 1\n|yy = 2\n}}\n|}\n* {{Item\n|m = 1\n|n = 2\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // 三级嵌套逐层累加，返回同级模板时恢复缩进。
        {
            input: '{{A|b={{B|c={{C|x=1}}}}|d={{D|y=2}}}}',
            output: '{{A\n|b = {{B\n  |c = {{C\n    |x = 1\n    }}\n  }}\n|d = {{D\n  |y = 2\n  }}\n}}',
            options: { minParams: 1 },
        },
        // 关闭嵌套缩进时，各层仅管道符使用基础缩进。
        {
            input: '{{A|b={{B|x=1}}}}',
            output: '{{A\n |b = {{B\n |x = 1\n}}\n}}',
            options: { minParams: 1, pipeIndent: 1, nestedIndent: 0 },
        },
        {
            input: '{{A|b={{B|x=1|y=2}}}}',
            output: '{{A\n|b = {{B\n    |x = 1\n    |y = 2}}}}',
            options: { minParams: 1, nestedIndent: 4, closingNewline: false },
        },
        {
            input: '{{A|b=<nowiki>{{B|x=1}}</nowiki><!--{{C|y=2}}-->}}',
            output: '{{A\n|b = <nowiki>{{B|x=1}}</nowiki><!--{{C|y=2}}-->\n}}',
            options: { minParams: 1 },
        },
        // 嵌套模板：内外层各自独立计算对齐宽度
        {
            input: '{{Outer|a=1|nested={{Inner|x=1|longkey=2}}|bc=3}}',
            output: '{{Outer\n|a      = 1\n|nested = {{Inner\n  |x       = 1\n  |longkey = 2\n  }}\n|bc     = 3\n}}',
            options: { minParams: 2, style: 'aligned' },
        },
        // 外层未达阈值但内层达阈值：仅排版内层
        {
            input: '{{Outer|only={{Inner|a=1|bc=2}}}}',
            output: '{{Outer|only={{Inner\n|a  = 1\n|bc = 2\n}}}}',
            options: { minParams: 2, style: 'aligned' },
        },
    ],
});

describe('style/template-layout: matchers, templateCustomSeparators and site independence', () => {
    it('supports include/exclude string normalization and exclude precedence', () => {
        const input = [
            '{{Template:Infobox_person|a=1|b=2}}',
            '{{infobox book|a=1|b=2}}',
            '{{Navbox|a=1|b=2}}',
        ].join('\n');

        const result = runLayout(input, {
            minParams: 2,
            include: ['infobox person', 'Infobox_book', 'Navbox'],
            exclude: ['Template:Infobox book'],
        });

        expect(result.code).toBe(
            [
                '{{Template:Infobox_person\n|a = 1\n|b = 2\n}}',
                '{{infobox book|a=1|b=2}}',
                '{{Navbox\n|a = 1\n|b = 2\n}}',
            ].join('\n'),
        );
    });

    it('supports RegExp matchers safely even with stateful g/y flags', () => {
        const includeRe = /^Infobox/gi;
        const excludeRe = /_draft$/gy;
        const input = [
            '{{Infobox_person|a=1|b=2}}',
            '{{Infobox_city|a=1|b=2}}',
            '{{Infobox_draft|a=1|b=2}}',
            '{{Other|a=1|b=2}}',
        ].join('\n');

        const tidier = createTidier({
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'style/template-layout': [
                    'on',
                    { minParams: 2, include: [includeRe], exclude: [excludeRe] },
                ],
            },
        });

        const expected = [
            '{{Infobox_person\n|a = 1\n|b = 2\n}}',
            '{{Infobox_city\n|a = 1\n|b = 2\n}}',
            '{{Infobox_draft|a=1|b=2}}',
            '{{Other|a=1|b=2}}',
        ].join('\n');

        // 连续调用多次确认不会因 RegExp.lastIndex 漂移导致漏匹配
        expect(tidier.tidy(input).code).toBe(expected);
        expect(tidier.tidy(input).code).toBe(expected);
        expect(tidier.tidy(expected).changed).toBe(false);
    });

    it('matches RegExp against full Template: prefix and cross-namespace titles', () => {
        const input = [
            '{{Infobox_person|a=1|b=2}}',
            '{{:Main Page|a=1|b=2}}',
            '{{Other|a=1|b=2}}',
        ].join('\n');

        const result = runLayout(input, {
            minParams: 2,
            include: [/^Template:Infobox_/, /^Main Page$/],
        });

        expect(result.appliedRules).toEqual(['style/template-layout']);
        expect(result.code).toBe(
            [
                '{{Infobox_person\n|a = 1\n|b = 2\n}}',
                '{{:Main Page\n|a = 1\n|b = 2\n}}',
                '{{Other|a=1|b=2}}',
            ].join('\n'),
        );
    });

    it('supports templateCustomSeparators overrides including disabling global customSeparators per template', () => {
        const input = [
            '{{GlobalTpl|a::1|bc=2}}',
            '{{ArrowTpl|a->1|bc=2}}',
            '{{DisabledTpl|a::1|bc=2}}',
            '{{DisabledEqualOnly|a=1|bc=2}}',
        ].join('\n');

        const result = runLayout(input, {
            minParams: 2,
            style: 'aligned',
            customSeparators: ['::'],
            templateCustomSeparators: {
                ArrowTpl: '->',
                DisabledTpl: [],
                'Template:DisabledEqualOnly': [],
            },
        });

        expect(result.code).toBe(
            [
                '{{GlobalTpl\n|a  :: 1\n|bc = 2\n}}',
                '{{ArrowTpl\n|a  -> 1\n|bc = 2\n}}',
                // DisabledTpl 关闭了 ::，因此 a::1 被视为匿名参数，allowAnonymous 为 false 时跳过
                '{{DisabledTpl|a::1|bc=2}}',
                // DisabledEqualOnly 仅关闭自定义分隔符，原生 = 仍然生效
                '{{DisabledEqualOnly\n|a  = 1\n|bc = 2\n}}',
            ].join('\n'),
        );
    });

    it('respects custom site namespace config via tidyAst without modifying global Parser.config', () => {
        const baseConfig = Parser.getConfig();
        const zhConfig = {
            ...baseConfig,
            namespaces: { ...baseConfig.namespaces, 10: '模板' },
            nsid: { ...baseConfig.nsid, 模板: 10 },
        };

        const input = '{{模板:信息框 测试|名=甲|英文名=Alpha}}\n{{其他模板|a=1|b=2}}';
        const root = Parser.parse(input, false, undefined, zhConfig);
        const options: TidyOptions = {
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'style/template-layout': [
                    'on',
                    {
                        minParams: 2,
                        style: 'aligned',
                        include: ['信息框_测试'],
                    },
                ],
            },
        };

        const first = tidyAst(root, options);
        expect(first.changed).toBe(true);
        expect(first.appliedRules).toEqual(['style/template-layout']);
        expect(first.warnings).toEqual([]);
        expect(first.code).toBe(
            '{{模板:信息框 测试\n|名     = 甲\n|英文名 = Alpha\n}}\n{{其他模板|a=1|b=2}}',
        );

        const second = tidyAst(root, options);
        expect(second.changed).toBe(false);
        expect(second.appliedRules).toEqual([]);
    });

    it('handles unnormalized leading whitespace text nodes before custom separators idempotently', () => {
        const root = Parser.parse('{{Infobox|  a::1|b::2}}');
        const tpl = root.firstChild;
        if (tpl !== undefined && tpl.type !== 'text' && tpl.is('template')) {
            const [firstParam] = tpl.getAllArgs();
            firstParam?.lastChild.insertAt(' ', 0);
        }

        const options: TidyOptions = {
            categories: { style: 'off', lint: 'off', hygiene: 'off' },
            rules: {
                'style/template-layout': ['on', { minParams: 2, customSeparators: ['::'] }],
            },
        };
        const expected = '{{Infobox\n|a :: 1\n|b :: 2\n}}';

        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: ['style/template-layout'],
            warnings: [],
        });

        const second = tidyAst(root, options);
        expect(second).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it('is disabled by default under zero-config and allowUnsafe without explicit rule opt-in', () => {
        const input = '{{Example|a=1|b=2|c=3|d=4|e=5|f=6}}';
        expect(tidy(input).changed).toBe(false);
        expect(tidy(input, { allowUnsafe: true }).changed).toBe(false);
    });

    it('throws TypeError on invalid rule options', () => {
        const invalidConfigs: Array<Record<string, unknown>> = [
            { minParams: 0 },
            { minParams: -1 },
            { minParams: 1.5 },
            { minParams: '2' },
            { style: 'pretty' },
            { keyWidthMode: 'utf16' },
            { include: 'Example' },
            { include: [''] },
            { include: ['   '] },
            { include: [123] },
            { exclude: {} },
            { customSeparators: '::' },
            { customSeparators: [''] },
            { customSeparators: [' :'] },
            { customSeparators: ['\n'] },
            { customSeparators: ['='] },
            { customSeparators: ['=>'] },
            { customSeparators: ['|'] },
            { customSeparators: ['a|b'] },
            { templateCustomSeparators: [] },
            { templateCustomSeparators: null },
            { templateCustomSeparators: { '': ['::'] } },
            { templateCustomSeparators: { Foo: '=' } },
            { templateCustomSeparators: { Foo: '=>' } },
            { templateCustomSeparators: { Foo: ['='] } },
            { templateCustomSeparators: { Foo: ['|'] } },
            { templateCustomSeparators: { Foo: 123 } },
            { allowAnonymous: 'yes' },
            { pipeIndent: -1 },
            { nestedIndent: -1 },
            { nestedIndent: 1.5 },
            { nestedIndent: '2' },
            { pipeIndent: 1.5 },
            { pipeIndent: '  ' },
            { pipeIndent: '\t' },
            { pipeIndent: '\n' },
            { spaceAfterPipe: 1 },
            { spaceBeforeSeparator: -1 },
            { spaceBeforeSeparator: 0.5 },
            { spaceAfterSeparator: -1 },
            { trailingSpaceOnEmptyValue: 'no' },
            { closingNewline: 0 },
        ];

        for (const badOptions of invalidConfigs) {
            expect(() =>
                tidy('{{Example|a=1|b=2}}', {
                    rules: {
                        'style/template-layout': ['on', badOptions as TemplateLayoutOptions],
                    },
                }),
            ).toThrow(TypeError);
        }
    });
});
