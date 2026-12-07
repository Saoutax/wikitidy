---
规则 ID: style/trailing-whitespace
分类: style
安全性: safe
零配置默认开启: 是
所属分类启用时默认开启: 是
支持 tidyAst: 是
---

# `style/trailing-whitespace`

## 规则说明

移除 MediaWiki wikitext 行尾、纯空白行以及文档末尾（EOF 前）中不影响渲染的 ASCII 空格（` `）与制表符（`\t`）。

## 设计动机与安全边界

行尾多余空格与制表符通常不可见，容易污染源码 diff 且在常规 MediaWiki 渲染中会被忽略。为确保不改变 wikitext 渲染语义或破坏受保护语法，本规则严格遵守以下边界：

1. **仅移除 ASCII 水平空白**：仅移除空格（` `）与制表符（`\t`）；保留 `\u00A0`（不换行空格）、`\u3000`（全角空格）等在 MediaWiki 与 HTML 中不会被折叠的 Unicode 空白字符。
2. **保护缩进 `<pre>` 行**：以 ASCII 空格开头的行（含全空白行）一律跳过并保留其行尾空白——缩进 `<pre>` 块打开后，仅含空格的行会延续 pre 块，清空行首空格会将其拆成两个 pre；仅含制表符的纯空白行不触发 pre，随行尾空白一并清空。
3. **受保护上下文与内部语法**：自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 等 `ext` 扩展标签、HTML 注释（`comment`）、模板调用/解析器函数/参数（`template` / `magic-word` / `arg`）以及各类标签属性（`ext-attrs` / `html-attrs` / `table-attrs` / `translate-attr`）内部，仅处理普通 wikitext 与外层结构（如标题、列表、表格单元格）行尾。

## 示例

### 常规清理

改写前：

```wikitext
== 标题 ==
第一段正文

* 列表项
```

改写后：

```wikitext
== 标题 ==
第一段正文

* 列表项
```

### 不会触发的边界情况

```wikitext
 缩进预格式化行
正文\u00A0
正文　
<nowiki>保留行尾空格  </nowiki>
<!-- 注释内行尾  -->
{{模板|参数值
}}
```

## 配置选项

本规则无需配置选项。
