---
ruleId: style/heading-space
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/heading-space`

## 规则说明

规范化 MediaWiki wikitext 标题等号（`=`）内侧的 ASCII 空格，在默认模式下统一为单空格（`== 标题 ==`），或在 `"never"` 模式下移除内侧多余空格（`==标题==`）。

仅修改标题文本最外层的首尾空白，不会改写标题内部嵌套的注释、`<span>` 或 `<nowiki>` 等内容。

## 设计动机与安全边界

统一的标题空格风格有助于提升源码可读性与 diff 整洁度，且在常规情况下不影响 MediaWiki 的渲染结果。为避免破坏语义，本规则对以下边界情况采取保守策略：

1. **纯空白标题**：若标题内仅包含空白字符而无其他内容（例如 `== ==`），移除空格会导致等号粘连（`====`）并破坏标题语法，因此保持原样；仅含注释的标题（如 `==<!--c-->==`）则会按配置正常格式化。
2. **`"never"` 模式下的等号边界**：若标题文本自身以 `=` 开头或结尾（例如 `== =标题= ==`），在 `"never"` 模式下会保留单个空格（必要时新增），防止文本中的 `=` 与外侧标题等号粘连并改变标题层级。
3. **受保护上下文**：自动跳过 `<nowiki>`、`<pre>`（含 `<pre format="wikitext">`）、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释内部。

> [!NOTE]
> 按 MediaWiki 标题语法，左右两侧连续等号取较小值作为标题层级。因此形如 `=== = =`（左 3 个、右 1 个 `=`）属于 1 级标题且标题正文为 `== = `；在 `"never"` 模式下外侧紧邻正文 `=` 仍会保留防粘连单空格（规范化为 `= == = =`）。

## 示例

### 默认模式（`spacing: 'always'`）

改写前：

```wikitext
==标题==
===   三级标题   ===
====导语<!--keep-->====
```

改写后：

```wikitext
== 标题 ==
=== 三级标题 ===
==== 导语<!--keep--> ====
```

### 紧凑模式（`spacing: 'never'`）

```ts
import { tidy } from 'wikitidy';

const result = tidy('== 标题 ==', {
    rules: {
        'style/heading-space': ['on', { spacing: 'never' }],
    },
});
// result.code === '==标题=='
```

### 不会触发的边界情况

```wikitext
== ==
<nowiki>==保留==</nowiki>
```

在 `"never"` 模式下，带边界等号的标题会保留防粘连单空格：

```wikitext
== =标题= ==
```

## 配置选项

```ts
export type HeadingSpaceSpacing = 'always' | 'never';

export interface HeadingSpaceOptions {
    /** 空格策略，默认为 `"always"`。 */
    readonly spacing?: HeadingSpaceSpacing;
}
```

- `spacing`: `'always' | 'never'`（默认 `'always'`）。传入其他值将抛出 `TypeError`。
