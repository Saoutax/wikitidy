---
ruleId: style/extlink-space
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/extlink-space`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

规范化外部链接 `[url text]` 中网址与显示文本之间的空白为单个 ASCII 空格，并移除无显示文本的外部链接中的多余尾随空白。

## 设计动机与安全边界

在 MediaWiki 中，外部链接的网址与显示文本之间只需单个空格分隔；多余空格或制表符在渲染时通常被折叠，清理后可保持源码整洁且不改变链接目标与显示语义：

1. **带文本外部链接**：将 `[https://example.com   示例]` 或 `[https://example.com\t示例]` 规范化为 `[https://example.com 示例]`，同时保留链接文本内部嵌套的模板、注释等节点。
2. **无文本外部链接**：将 `[https://example.com   ]` 中的尾随空白移除，化简为 `[https://example.com]`；若显示标签仅含制表符等清理后会变空的内容，则予以保留以避免改变自动编号。
3. **受保护上下文**：自动跳过 `<nowiki>`、`<pre>`（含 `<pre format="wikitext">`）、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释内部。

## 示例

改写前：

```wikitext
参见 [https://example.com   此处] 与 [https://example.org  ]。
```

改写后：

```wikitext
参见 [https://example.com 此处] 与 [https://example.org]。
```
