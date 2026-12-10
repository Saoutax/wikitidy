---
ruleId: hygiene/redundant-link-pipe
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/redundant-link-pipe`

## 规则说明

清理与目标等价且不改变最终渲染结果的冗余内部链接管道符，将 `[[target|target]]` 化简为 `[[target]]`。

## 设计动机与安全边界

移除冗余管道符可以减少源码噪音。本规则会基于当前站点配置校验并比对链接目标与显示文本；当两者指向同一标题时，将目标同步为显示文本并移除管道符（如 `[[ Foo |Foo]]` -> `[[Foo]]`、`[[a_b|a b]]` -> `[[a b]]`、`[[foo|Foo]]` -> `[[Foo]]`），在保持显示文本完全不变的同时达到最精简形式。以下情况会**自动跳过**：

1. **显示敏感字符**：包含 `#`（锚点）、`%`（百分号编码）或 `|`。
2. **显示文本含首尾空白**：例如 `[[Foo| Foo ]]`，避免丢失显示文本空白。
3. **前导冒号或无效标题**：以 `:` 开头（例如 `[[:Category:示例|Category:示例]]`）或标题无效。
4. **含复杂语法**：目标或显示文本包含模板、注释或标签等非纯文本内容。
5. **特殊命名空间链接**：仅处理普通内部链接，自动跳过分类、文件等特殊命名空间链接（依赖站点配置识别命名空间别名）。
6. **受保护上下文**：自动跳过 `<nowiki>`、`<pre>`（含 `<pre format="wikitext">`）、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释内部。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 hygiene 分类
tidy('[[示例页面|示例页面]]', {
    categories: { hygiene: 'on' },
});

// 方式二：单独启用本规则
tidy('[[示例页面|示例页面]]', {
    rules: { 'hygiene/redundant-link-pipe': 'on' },
});
```

> [!NOTE]
> 首字母大小写是否等价由 `wikiparser-node` 的 `Parser.config.capitalLinks` 决定（默认为 `true`；在 Wiktionary 等大小写敏感站点中将其设为 `false` 后，规则会自动跳过 `[[foo|Foo]]`）。

## 示例

### 触发化简

改写前：

```wikitext
参见[[帮助页面|帮助页面]]、[[Foo_Bar|Foo Bar]]与[[mediaWiki|MediaWiki]]。
```

改写后：

```wikitext
参见[[帮助页面]]、[[Foo Bar]]与[[MediaWiki]]。
```

### 不会触发的边界情况

```wikitext
[[#节|#节]]
[[Foo#节|Foo]]
[[Foo%20Bar|Foo%20Bar]]
[[Foo| Foo ]]
[[:Category:示例|Category:示例]]
[[示例|不同显示文本]]
<nowiki>[[示例|示例]]</nowiki>
```
