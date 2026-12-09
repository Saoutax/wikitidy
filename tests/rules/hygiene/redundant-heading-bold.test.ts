import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, tidyAst } from '../../../src/index.js';
import { redundantHeadingBold } from '../../../src/rules/hygiene/redundant-heading-bold.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(redundantHeadingBold, {
    valid: [
        // 普通标题与纯斜体标题保持原样。
        '== 标题 ==',
        "== ''斜体标题'' ==",
        '== <i>斜体标题</i> ==',
        '== <em>强调标题</em> ==',
        // 非章节标题的正文加粗与 HTML 标题标签保持原样。
        "正文中的 '''粗体''' 与 <b>粗体</b> 和 <strong>粗体</strong>。",
        '<h2><b>HTML 二级标题</b></h2>',
        "<h3>'''HTML 三级标题'''</h3>",
        // 带属性的 b / strong 标签保持原样（包括含注释的属性槽）。
        '== <b id="anchor">标题</b> ==',
        '== <strong class="lead">标题</strong> ==',
        '== <b style="color:red">标题</b> ==',
        '== <b data-x>标题</b> ==',
        '== <b <!-- keep -->>标题</b> ==',
        '== <b>标题</b <!-- keep -->> ==',
        // CSS 行内样式加粗保持原样。
        '== <span style="font-weight:bold">标题</span> ==',
        '== <span style="font-weight:700">标题</span> ==',
        // 未闭合、孤立或畸形自闭合加粗标记保持原样。
        "== '''标题 ==",
        '== <b>标题 ==',
        '== 标题</b> ==',
        '== <strong>标题 ==',
        '== <b/>标题 ==',
        '== <b>标题</b/> ==',
        "== '''标题 ==\n== 另一标题''' ==",
        '== <b>标题 ==\n== 另一标题</b> ==',
        // 跨容器未成对闭合保持原样。
        "== '''[[页面|显示''']] ==",
        '== <b>[[页面|</b>显示]] ==',
        // 移除后会导致容器为空或纯空白时保持原样。
        "== '''''' ==",
        "== ''' ''' ==",
        '== <b></b> ==',
        '== <strong> </strong> ==',
        '== [[页面|<b></b>]] ==',
        "== [https://example.com ''' '''] ==",
        '== -{zh-cn:<b></b>; zh-tw:乙}- ==',
        // 防止单引号粘连（产生新的斜体或粗体引号）。
        "== ''''''a''''' ==",
        "== '''''a'''''' ==",
        "== a'<b>'b</b> ==",
        "== <b>'</b>'a ==",
        "== ''<b>''a</b> ==",
        // 防止移除标记后左右文本直接拼出新的行内 wikitext 语法。
        '== [<b>[a]]</b> ==',
        '== {<b>{foo}}</b> ==',
        '== -<b>{a}-</b> ==',
        '== <<b>nowiki>a</nowiki></b> ==',
        '== http<b>://example.com</b> ==',
        '== http:<b>//example.com</b> ==',
        '== ~<b>~a</b> ==',
        '== _<b>_TOC__</b> ==',
        '== -{zh-cn:a<b>=</b>>b}- ==',
        // 跨越嵌入控制标签配对的加粗保持原样。
        "== '''标题<noinclude>'''</noinclude> ==",
        '== <b>标题<noinclude></b></noinclude> ==',
        "== '''标题<includeonly>'''</includeonly> ==",
        // 受保护上下文与不直接渲染为标题文本的容器保持原样。
        "== <nowiki>'''原文'''</nowiki> ==",
        '== <nowiki><b>原文</b></nowiki> ==',
        "== <!-- '''注释''' --> ==",
        '== <!-- <b>注释</b> --> ==',
        "<nowiki>== '''标题''' ==</nowiki>",
        "<pre>== '''标题''' ==</pre>",
        "<pre format=\"wikitext\">\n== '''标题''' ==\n</pre>",
        "<syntaxhighlight lang=\"wikitext\">== '''标题''' ==</syntaxhighlight>",
        "<poem>\n== '''标题''' ==\n</poem>",
        "<math>== '''标题''' ==</math>",
        "<!-- == '''标题''' == -->",
        "== 标题<ref>'''脚注粗体'''</ref> ==",
        '== 标题<ref><b>脚注粗体</b></ref> ==',
        "== {{lang|en|'''Text'''}} ==",
        '== {{模板|<b>参数</b>}} ==',
        // 隐藏、全局规则、页面标题或非正文展示的语言转换器跳过。
        "== -{H|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
        "== -{A|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
        "== -{T|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
        "== -{-|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
        "== -{D|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
        "== -{N|'''标题'''}- ==",
        // 单向转换的源词部分（converter-rule-from）保持原样。
        "== -{'''原'''=>zh-cn:甲}- ==",
    ],
    invalid: [
        // 1–6 级 wikitext 章节标题中的 '''、<b>、<strong>。
        {
            input: "= '''一级标题''' =",
            output: '= 一级标题 =',
        },
        {
            input: "== '''二级标题''' ==",
            output: '== 二级标题 ==',
        },
        {
            input: "=== '''三级标题''' ===",
            output: '=== 三级标题 ===',
        },
        {
            input: "====== '''六级标题''' ======",
            output: '====== 六级标题 ======',
        },
        {
            input: '== <b>标题</b> ==',
            output: '== 标题 ==',
        },
        {
            input: '== <strong>标题</strong> ==',
            output: '== 标题 ==',
        },
        // 大小写不敏感与仅含空白的属性槽。
        {
            input: '== <B>大写粗体</B> ==',
            output: '== 大写粗体 ==',
        },
        {
            input: '== <STRONG>大写强调</STRONG> ==',
            output: '== 大写强调 ==',
        },
        {
            input: '== <b >空白属性槽</b > ==',
            output: '== 空白属性槽 ==',
        },
        // 粗斜体 ''''' 降级保留斜体 ''，及多种合法粗斜体组合。
        {
            input: "== '''''粗斜体标题''''' ==",
            output: "== ''粗斜体标题'' ==",
        },
        {
            input: "== '''''A'''B'' ==",
            output: "== ''AB'' ==",
        },
        {
            input: "== ''A'''B''''' ==",
            output: "== ''AB'' ==",
        },
        {
            input: "== '''A''B''C''' ==",
            output: "== A''B''C ==",
        },
        {
            input: "== ''A'''B'''C'' ==",
            output: "== ''ABC'' ==",
        },
        {
            input: "== '''A''B'''C'' ==",
            output: "== A''BC'' ==",
        },
        {
            input: "== ''A'''B''C''' ==",
            output: "== ''AB''C ==",
        },
        {
            input: "== ''A'''''B''' ==",
            output: "== ''A''B ==",
        },
        {
            input: "== '''A'''''B'' ==",
            output: "== A''B'' ==",
        },
        // 局部加粗与多段加粗。
        {
            input: "== '''重点'''说明 ==",
            output: '== 重点说明 ==',
        },
        {
            input: "== '''Note''': details ==",
            output: '== Note: details ==',
        },
        {
            input: "== '''A''' 和 '''B''' ==",
            output: '== A 和 B ==',
        },
        {
            input: '== <b>A</b> 与 <strong>B</strong> ==',
            output: '== A 与 B ==',
        },
        // 嵌套冗余加粗与包裹其他内联节点。
        {
            input: "== <b>'''标题'''</b> ==",
            output: '== 标题 ==',
        },
        {
            input: "== '''<b>标题</b>''' ==",
            output: '== 标题 ==',
        },
        {
            input: '== <b><b>双重粗体</b></b> ==',
            output: '== 双重粗体 ==',
        },
        {
            input: '== <span class="x"><b>标题</b></span> ==',
            output: '== <span class="x">标题</span> ==',
        },
        {
            input: "== '''[[链接]]''' ==",
            output: '== [[链接]] ==',
        },
        {
            input: "== '''标题''' <!-- keep --> ==",
            output: '== 标题 <!-- keep --> ==',
        },
        // 紧邻合法字面撇号但移除后不产生新引号粘连。
        {
            input: "== ''''s''' ==",
            output: "== 's ==",
        },
        {
            input: "== '''a'''' ==",
            output: "== a' ==",
        },
        // 标题内嵌套链接显示文本与外链显示文本。
        {
            input: "== [[目标|'''显示''']] ==",
            output: '== [[目标|显示]] ==',
        },
        {
            input: '== [[目标|<b>显示</b>]] ==',
            output: '== [[目标|显示]] ==',
        },
        {
            input: "== [https://example.com '''外链'''] ==",
            output: '== [https://example.com 外链] ==',
        },
        {
            input: '== [https://example.com <strong>外链</strong>] ==',
            output: '== [https://example.com 外链] ==',
        },
        {
            input: "== '''[[目标|'''显示''']]''' ==",
            output: '== [[目标|显示]] ==',
        },
        // 标题内无全局副作用的可见语言转换器及其多层嵌套。
        {
            input: "== -{'''标题'''}- ==",
            output: '== -{标题}- ==',
        },
        {
            input: "== -{R|'''标题'''}- ==",
            output: '== -{R|标题}- ==',
        },
        {
            input: "== -{S|zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
            output: '== -{S|zh-cn:甲; zh-tw:乙}- ==',
        },
        {
            input: "== -{zh-cn:'''甲'''; zh-tw:'''乙'''}- ==",
            output: '== -{zh-cn:甲; zh-tw:乙}- ==',
        },
        {
            input: "== -{'''原'''=>zh-cn:'''甲'''}- ==",
            output: "== -{'''原'''=>zh-cn:甲}- ==",
        },
        {
            input: "== -{zh-cn:[[A|'''甲''']]; zh-tw:[[B|<b>乙</b>]]}- ==",
            output: '== -{zh-cn:[[A|甲]]; zh-tw:[[B|乙]]}- ==',
        },
        {
            input: "== [[A|-{zh-cn:'''甲'''; zh-tw:'''乙'''}-]] ==",
            output: '== [[A|-{zh-cn:甲; zh-tw:乙}-]] ==',
        },
        // 移除加粗后若首尾紧邻等号，自动补防粘连单空格保护标题层级。
        {
            input: "=='''=标题='''==",
            output: '== =标题= ==',
        },
        {
            input: '==<b>标题=</b>==',
            output: '==标题= ==',
        },
        {
            input: "=='''='''==",
            output: '== = ==',
        },
        {
            input: "== '''=标题=''' ==",
            output: '== =标题= ==',
        },
        // 同行同时存在安全与不安全加粗对：仅清理安全对，保留有粘连风险的对。
        {
            input: "== '''安全''' <b>'</b>'危险 ==",
            output: "== 安全 <b>'</b>'危险 ==",
        },
        // 标题内含不跨界的 <noinclude> 时，仅清理各自区间内的成对加粗。
        {
            input: "== '''标题'''<noinclude>'''草稿'''</noinclude> ==",
            output: '== 标题<noinclude>草稿</noinclude> ==',
        },
    ],
});

describe('hygiene/redundant-heading-bold default safety and tidyAst', () => {
    const sample = "== '''标题''' ==";

    it('is disabled by default even when hygiene category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { hygiene: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { hygiene: 'on' }, allowUnsafe: true }).code).toBe(
            sample,
        );
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, {
            rules: { 'hygiene/redundant-heading-bold': 'on' },
        });
        expect(result.code).toBe('== 标题 ==');
        expect(result.changed).toBe(true);
        expect(result.appliedRules).toEqual(['hygiene/redundant-heading-bold']);
    });

    it('is idempotent across repeated tidyAst calls on the same AST root', () => {
        const input = "== '''''粗斜体''''' 与 <b>粗体</b> ==";
        const root = Parser.parse(input);
        const options = {
            categories: { style: 'off' as const, lint: 'off' as const, hygiene: 'off' as const },
            rules: { 'hygiene/redundant-heading-bold': 'on' as const },
        };

        const first = tidyAst(root, options);
        expect(first).toEqual({
            code: "== ''粗斜体'' 与 粗体 ==",
            changed: true,
            appliedRules: ['hygiene/redundant-heading-bold'],
            warnings: [],
        });

        const second = tidyAst(root, options);
        expect(second).toEqual({
            code: "== ''粗斜体'' 与 粗体 ==",
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
