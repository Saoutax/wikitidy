---
ruleId: hygiene/duplicate-category
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/duplicate-category`

## 规则说明

移除页面顶层重复出现的分类，并清理删除分类行后产生的多余空行与相邻空白。

## 设计动机与安全边界

1. **排序关键字（sortKey）保护**：
    - 均无或均为空排序关键字，或排序关键字相同时，保留最早出现的分类并移除后续重复项。
    - 无/空排序关键字在前、且后续存在唯一非空排序关键字时，移除前面的无排序关键字分类并保留最早出现的带排序关键字分类。
    - 非空排序关键字在前而无/空排序关键字在后，或存在多个不同的非空排序关键字时，该分类整组跳过。
    - 空格排序关键字（如 `[[Category:示例| ]]`）视为有效非空排序关键字。
2. **仅处理顶层分类**：跳过模板、表格、`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释内部以及行首空格预格式化行中的分类。
3. **模板页整页跳过**：包含 `<noinclude>`、`<includeonly>` 或 `<onlyinclude>` 的页面整页跳过。
4. **复杂语法跳过**：分类名或排序关键字包含模板、参数、注释等非纯文本内容，或包含 `#fragment` 锚点时不参与去重。
5. **空白与语法保护**：仅清理本次删除分类直接产生的空白行或相邻多余空格，不改动页面原有空行（含带前导空格的空白行）；若移除逻辑行首（含仅前置 HTML 注释）的分类后会露出 MediaWiki 行首块级语法（如 `*`、`#`、`;`、`:`、`=`、`----`、`{|`）或任意非纯文本语法（如模板、解析器函数、链接、标签等），或删除重复分类可能形成标题、拼接行内语法（如 `==文本==[[Category:A]]`），则保留受影响的分类不动。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 hygiene 分类
tidy('[[Category:示例]]\n[[Category:示例]]', {
    categories: { hygiene: 'on' },
});

// 方式二：单独启用本规则
tidy('[[Category:示例]]\n[[Category:示例]]', {
    rules: { 'hygiene/duplicate-category': 'on' },
});
```

## 示例

### 触发去重

改写前：

```wikitext
正文1

[[Category:示例]]

正文2

[[Category:示例|排序]]
[[Category:其他]]
[[Category:其他]]
```

改写后：

```wikitext
正文1

正文2

[[Category:示例|排序]]
[[Category:其他]]
```

### 不会触发的边界情况

```wikitext
[[Category:示例|A]]
[[Category:示例]]

[[Category:示例|A]]
[[Category:示例|B]]

[[Category:{{PAGENAME}}]]
[[Category:{{PAGENAME}}]]

<noinclude>[[Category:模板]]</noinclude>
[[Category:模板]]
```
