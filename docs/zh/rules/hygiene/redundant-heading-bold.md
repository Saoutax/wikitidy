---
ruleId: hygiene/redundant-heading-bold
category: hygiene
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `hygiene/redundant-heading-bold`

## 规则说明

移除 1–6 级 MediaWiki 章节标题（`=` 至 `======`）中成对闭合的冗余加粗标记（`'''`、`'''''` 与无属性 `<b>` / `<strong>`），并在粗斜体场景下保留斜体样式。

## 设计动机与安全边界

在大多数 MediaWiki 皮肤中，章节标题本身已承担层级强调，额外添加 `'''`、`<b>` 或 `<strong>` 通常属于冗余写法。然而，部分皮肤（例如 Vector 2022 的二级标题）默认字重并非粗体，且移除加粗可能影响页面目录样式、HTML 语义或标题中的局部强调对比，因此本规则标记为 `unsafe` 且默认关闭（即使开启 `hygiene` 分类与 `allowUnsafe` 也不会自动启用，需在 `rules` 中显式开启）。

本规则会处理标题内的整行与局部加粗（包括标题内嵌的内部/外部链接显示文本与可见行内语言转换器输出），并将成对的 `'''''` 降级为 `''` 以保留斜体；若移除加粗后标题首尾紧邻等号（如 `=='''=标题='''==`），会自动在紧邻侧补入单个空格以防改变标题层级。

以下情况会**自动跳过**：

1. **非 wikitext 章节标题**：正文中的加粗以及 HTML `<h1>`–`<h6>` 标签。
2. **带属性的加粗标签与 CSS 样式**：含任意属性的 `<b>`/`<strong>`（如 `<b id="anchor">`、`<strong class="lead">`）以及 `<span style="font-weight:bold">` 等行内样式。
3. **未闭合、孤立或跨界标记**：未成对闭合的 `'''`、`<b>`、`<strong>`，以及跨越 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 配对的加粗。
4. **可能破坏语法或清空内容的情况**：移除或降级后会导致单引号粘连、意外拼出新语法（如 `[[`、`{{`、`-{`、`://` 等），或导致标题、链接显示文本、转换目标变为空白。
5. **非直接展示与受保护上下文**：`<ref>`、`<nowiki>`、`<pre>`（含 `<pre format="wikitext">`）、`<syntaxhighlight>`、`<poem>`、`<math>` 等扩展标签内部，HTML 注释、模板/魔术字参数，以及含隐藏、全局规则或非当前位置输出标志（如 `H`、`A`、`T`、`-`、`D`、`N`）的语言转换器和单向转换源词部分。

## 启用方式

```ts
import { tidy } from 'wikitidy';

tidy("== '''简介''' ==", {
    rules: { 'hygiene/redundant-heading-bold': 'on' },
});
```

## 示例

### 触发清理

改写前：

```wikitext
== '''简介''' ==
=== '''''背景'''''与<b>概要</b> ===
==== [[示例页面|<strong>示例页面</strong>]] ====
== -{zh-cn:'''甲'''; zh-tw:'''乙'''}- ==
=='''=等号标题='''==
```

改写后：

```wikitext
== 简介 ==
=== ''背景''与概要 ===
==== [[示例页面|示例页面]] ====
== -{zh-cn:甲; zh-tw:乙}- ==
== =等号标题= ==
```

> [!TIP]
> 与 `hygiene/redundant-link-pipe` 同时启用时，`==== [[示例页面|<strong>示例页面</strong>]] ====` 会在单次整理中进一步化简为 `==== [[示例页面]] ====`。

### 不会触发的边界情况

```wikitext
== ''仅斜体'' ==
<h2><b>HTML 标题</b></h2>
== <b id="anchor">带属性粗体</b> ==
== <span style="font-weight:bold">CSS 加粗</span> ==
== '''未闭合粗体 ==
== '''''' ==
== a'<b>'b</b> ==
== 标题<ref>'''脚注粗体'''</ref> ==
== {{lang|en|'''Text'''}} ==
== -{H|zh-cn:'''甲'''}- ==
== <nowiki>'''原文'''</nowiki> ==
```
