# 规则参考

`wikitidy` 中的每条内置规则都归属于以下三个分类之一，并声明自身的安全级别（`safety`）：

- **`style`**：仅调整空白、换行与排版，不改写语法结构。零配置默认开启其中安全且非主观的规则。
- **`lint`**：明确的语法错误修复，对于存在多种可能解释的歧义写法会保持原样。默认关闭，需显式开启。
- **`hygiene`**：通用冗余语法化简与去重。默认关闭，需显式开启。

关于如何在配置中开启、关闭或覆盖规则，请参阅 [配置指南](../configuration.md)。

## 内置规则列表

<!-- rules-table:start -->

| 规则 ID                                                                     | 默认行为 | 说明                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`style/behavior-switch`](style/behavior-switch.md)                         | 关闭     | 将 MediaWiki 状态开关（如 `__notoc__`、`__NOCC__`、`__无目录__`、`＿＿目次＿＿`）统一规范化为半角双下划线与标准英文全大写写法（如 `__NOTOC__`、`__NOCONTENTCONVERT__`、`__TOC__`）。 |
| [`style/extlink-space`](style/extlink-space.md)                             | 开启     | 规范化外部链接 `[url text]` 中网址与显示文本之间的空白为单个 ASCII 空格，并移除无显示文本的外部链接中的多余尾随空白。                                                                |
| [`style/heading-blank-lines`](style/heading-blank-lines.md)                 | 关闭     | 规范化顶层章节标题前后的空行数量，默认在标题前保留 1 个空行、标题后不留空行，并对连续相邻标题豁免空行插入。                                                                          |
| [`style/heading-space`](style/heading-space.md)                             | 开启     | 规范化 MediaWiki wikitext 标题等号（`=`）内侧的 ASCII 空格，在默认模式下统一为单空格（`== 标题 ==`），或在 `"never"` 模式下移除内侧多余空格（`==标题==`）。                          |
| [`style/list-marker-space`](style/list-marker-space.md)                     | 开启     | 规范化列表标记（`*`、`#` 以及可选的 `;`、`:`）后的空白为单个 ASCII 空格，跳过空列表项与模板、标签等受保护上下文。                                                                    |
| [`style/template-layout`](style/template-layout.md)                         | 关闭     | 为参数数量达到阈值的普通模板执行多行换行与参数分隔符排版，支持固定空格、分隔符起始位置对齐、紧凑三种预设以及黑白名单、额外自定义分隔符（如 `::`）与细粒度空白选项。                  |
| [`style/template-name`](style/template-name.md)                             | 关闭     | 格式化普通模板调用的名称写法，支持首字母大小写、下划线与空格统一、连续分隔符折叠、外侧水平空白修剪以及黑白名单过滤。                                                                 |
| [`style/trailing-categories`](style/trailing-categories.md)                 | 关闭     | 将页面顶层的分类统一移动到页面末尾；若配置了 `langlinkPrefixes`，同时将匹配的跨语言链接移动到分类之后的最末尾。各类链接均保持原有相对顺序。                                          |
| [`style/trailing-whitespace`](style/trailing-whitespace.md)                 | 开启     | 移除 MediaWiki wikitext 行尾、纯空白行以及文档末尾中不影响渲染的 ASCII 空格（` `）与制表符（`\t`）。                                                                                 |
| [`style/void-tag-style`](style/void-tag-style.md)                           | 关闭     | 规范化无属性 HTML 空元素（`br`、`hr`、`wbr`）的书写风格与标签名大小写，支持 `html5`（`<br>`）与 `xhtml`（`<br />`）两种模式。                                                        |
| [`lint/blank-alt`](lint/blank-alt.md)                                       | 关闭     | 移除文件嵌入语法中取值为空的 `alt=` 参数（例如将 `[[File:Example.png\|alt=]]` 修复为 `[[File:Example.png]]`）。                                                                      |
| [`lint/charinsert-whitespace`](lint/charinsert-whitespace.md)               | 关闭     | 移除多行 `<charinsert>` 扩展标签内内容行之间换行符两侧的多余空白字符。                                                                                                               |
| [`lint/duplicate-attribute`](lint/duplicate-attribute.md)                   | 关闭     | 移除 HTML 或扩展标签中空值或与前值相同的重复属性（例如 `<span id="a" id="a">`）。                                                                                                    |
| [`lint/inline-table-pipe`](lint/inline-table-pipe.md)                       | 关闭     | 将表格跨行单元格文本中出现的 `\|\|` 替换为换行后的新单元格分隔符（td 为 `\n\|`，th 为 `\n!`，caption 为 `\n\|+`）。                                                                  |
| [`lint/invalid-conversion-flag`](lint/invalid-conversion-flag.md)           | 关闭     | 将语言转换器（`-{...}-`）中误写为小写的转换标志转换为大写（例如将 `-{h\|foo}-` 修复为 `-{H\|foo}-`）。                                                                               |
| [`lint/invalid-image-parameter`](lint/invalid-image-parameter.md)           | 关闭     | 移除 `<gallery>` 或 `[[File:...]]` 中无效的图片参数及不允许出现的宽度参数（例如 `[[File:Example.png\|frame\|100px]]`）。                                                             |
| [`lint/misplaced-self-closing-tag`](lint/misplaced-self-closing-tag.md)     | 关闭     | 启发式修复同一行内误将行内格式闭合标签写成自闭合标签的笔误（例如将 `<small>文本<small/>` 修复为 `<small>文本</small>`）。                                                            |
| [`lint/redirect-link-text`](lint/redirect-link-text.md)                     | 关闭     | 移除重定向目标链接中无用的显示文本（例如将 `#REDIRECT [[Target\|Display]]` 修复为 `#REDIRECT [[Target]]`）。                                                                         |
| [`lint/self-closing-end-tag`](lint/self-closing-end-tag.md)                 | 关闭     | 修复 wikitext 中“既是闭合标签又带有自闭合斜杠”的明显语法错误（例如将 `</b/>` 修复为 `</b>`）。                                                                                       |
| [`lint/unbalanced-heading-quote`](lint/unbalanced-heading-quote.md)         | 关闭     | 移除章节标题末尾孤立的未闭合粗体或斜体引号（例如将 `== 标题 '' ==` 修复为 `== 标题 ==`；单独运行本规则而不启用 `style/heading-space` 时会保留引号原位置空格，产出 `== 标题  ==`）。  |
| [`lint/unescaped-query-equal`](lint/unescaped-query-equal.md)               | 关闭     | 将匿名模板参数中 URL 查询字符串内未转义的 `=` 替换为 `{{=}}`（例如将 `{{cite web\|https://example.com?a=1}}` 修复为 `{{cite web\|https://example.com?a{{=}}1}}`）。                  |
| [`lint/unnecessary-url-encoding`](lint/unnecessary-url-encoding.md)         | 关闭     | 解码内部链接目标及文件 `link=` 参数中不必要的百分号编码（例如将 `[[Foo%20Bar]]` 解码为 `[[Foo Bar]]`）。                                                                             |
| [`lint/useless-fragment`](lint/useless-fragment.md)                         | 关闭     | 移除分类、文件等非页面链接目标中无效的 `#fragment` 锚点（例如将 `[[Category:Foo#bar]]` 修复为 `[[Category:Foo]]`）。                                                                 |
| [`lint/wikilink-in-extlink`](lint/wikilink-in-extlink.md)                   | 关闭     | 修复外部链接显示文字中嵌套内部链接（`[[...]]`）或带链接文件嵌入（`[[File:...]]`）的语法错误（对应 MediaWiki Linter 的 `wikilink-in-extlink`）。                                      |
| [`hygiene/duplicate-category`](hygiene/duplicate-category.md)               | 关闭     | 移除页面顶层重复出现的分类，并清理删除分类行后产生的多余空行与相邻空白。                                                                                                             |
| [`hygiene/duplicate-image-option`](hygiene/duplicate-image-option.md)       | 关闭     | 移除文件嵌入（`[[File:...]]`）、图库（`<gallery>`）与图像映射（`<imagemap>`）中重复出现且语义完全等价的内置图片选项，保留首次出现并移除后续重复项。                                  |
| [`hygiene/redundant-heading-bold`](hygiene/redundant-heading-bold.md)       | 关闭     | 移除 1–6 级 MediaWiki 章节标题（`=` 至 `======`）中成对闭合的冗余加粗标记（`'''`、`'''''` 与无属性 `<b>` / `<strong>`），并在粗斜体场景下保留斜体样式。                              |
| [`hygiene/redundant-link-pipe`](hygiene/redundant-link-pipe.md)             | 关闭     | 清理与目标等价且不改变最终渲染结果的冗余内部链接管道符，将 `[[target\|target]]` 化简为 `[[target]]`。                                                                                |
| [`hygiene/redundant-template-prefix`](hygiene/redundant-template-prefix.md) | 关闭     | 移除模板调用中冗余的模板命名空间前缀（例如将 `{{Template:Example}}` 化简为 `{{Example}}`），依据当前站点配置动态识别所有模板命名空间别名。                                           |

<!-- rules-table:end -->
