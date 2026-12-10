---
ruleId: lint/wikilink-in-extlink
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/wikilink-in-extlink`

## 规则说明

修复外部链接显示文字中嵌套内部链接（`[[...]]`）或带链接文件嵌入（`[[File:...]]`）的语法错误（对应 MediaWiki Linter 的 `wikilink-in-extlink`）。

- 将外部链接中的内部链接拆解为纯显示文本（例如 `[https://example.com [[Foo|bar]]]` -> `[https://example.com bar]`）；
- 为外部链接中未显式取消链接的文件嵌入补充或改写为空 `link=` 参数（例如 `[https://example.com [[File:Example.png]]]` -> `[https://example.com [[File:Example.png|link=]]]`）。

## 设计动机与安全边界

在 HTML 中 `<a>` 标签不允许互相嵌套。当外部链接的显示文字里出现内部链接或默认带链接的图片时，浏览器会强行拆分标签结构，导致外部链接截断或内部链接失效。

由于拆解内部链接会移除原有的内部链接跳转语义，为文件嵌入补充 `|link=` 也会取消图片本身的点击跳转，均会改变最终链接交互行为，因此本规则标记为 **`unsafe`** 且默认关闭（即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用）。

对于外部链接中嵌套 `<ref>` 等非 `[[...]]` 形式的情况，本规则会保持原样。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

tidy('[https://example.com [[Foo|bar]]]', {
    rules: { 'lint/wikilink-in-extlink': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
[https://example.com [[Foo]]]
[https://example.com [[Foo|bar]]]
[https://example.com [[File:Example.png]]]
[https://example.com [[File:Example.png|link=Bar]]]
```

改写后：

```wikitext
[https://example.com Foo]
[https://example.com bar]
[https://example.com [[File:Example.png|link=]]]
[https://example.com [[File:Example.png|link=]]]
```

### 不会触发的边界情况

```wikitext
[https://example.com 示例文本]
[https://example.com [[File:Example.png|link=]]]
[https://example.com <ref>[[Foo]]</ref>]
<nowiki>[https://example.com [[Foo]]]</nowiki>
```
