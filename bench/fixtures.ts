/** 构造贴近真实 MediaWiki 条目结构的重复章节，用于不同规模的性能基准测试。 */
const buildSection = (index: number): string => `=='''第 ${index} 节：概述与背景'''==   
本节介绍 [[条目_${index}|条目_${index}]] 的相关背景，以及 [https://example.org/wiki/Page_${index}%20Info   外部参考资料]。

{{Template:InfoCard | title = 示例卡片 ${index} | status = active | status = active | note = {{Cite web|url=https://example.org/${index}|title=来源 ${index}}} }}

*无序列表项 ${index}-1   
**嵌套列表项 ${index}-2<br/>换行内容
#有序列表项 ${index}-3

{| class="wikitable" id="tbl-${index}" id="tbl-${index}"
! 名称 !! 数值 !! 说明
|-
| 项目 A || ${index * 10} || 详见 [[帮助:示例#章节_${index}|帮助]]
|-
| 项目 B || ${index * 20} || 保留内容 <nowiki>==不该修改==   </nowiki>
|}

<!-- 注释块 ${index}：保留原样   -->
<syntaxhighlight lang="ts">
const x = ${index};   
</syntaxhighlight>


===子节 ${index}.1===
段落正文包含冗余空行与失效自闭合标签。</br>

[[Category:基准测试]]
[[Category:示例分类_${index % 5}]]
`;

/** 构造包含信息框、多级章节、模板、表格、受保护块与分类的基准测试文档。 */
const buildArticle = (sectionCount: number): string => {
    const header = [
        '__toc__',
        '{{Infobox topic',
        '| name = 性能基准示例条目',
        '| type = 测试文档',
        '| description = 用于衡量 wikitidy 三阶段流水线与 AST 规则在不同文档规模下的耗时表现。',
        '| tags = {{Flatlist|',
        '* MediaWiki',
        '* Wikitext',
        '* AST',
        '}}',
        '}}',
        '',
        '这是导言段落，包含 [[链接|链接]] 与 [https://example.org/intro   介绍链接]。   ',
        '',
    ].join('\n');

    const sections = Array.from({ length: sectionCount }, (_, i) => buildSection(i + 1)).join('\n');
    return `${header}\n${sections}`;
};

/** 小型条目（约 2 KB）。 */
export const SMALL_DOC = buildArticle(2);

/** 中型典型条目（约 15 KB）。 */
export const MEDIUM_DOC = buildArticle(20);

/** 大型长条目（约 80 KB）。 */
export const LARGE_DOC = buildArticle(110);
