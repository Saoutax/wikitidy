---
ruleId: lint/unbalanced-heading-quote
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/unbalanced-heading-quote`

## 规则说明

移除章节标题末尾孤立的未闭合粗体或斜体引号（例如将 `== 标题 '' ==` 修复为 `== 标题 ==`；单独运行本规则而不启用 `style/heading-space` 时会保留引号原位置空格，产出 `== 标题  ==`）。

## 设计动机与安全边界

移除标题末尾孤立的 `''` 或 `'''` 会改变标题最终渲染出的字面文本，因此本规则标记为 `unsafe` 且默认关闭。引号后仍有正文或存在多组引号的歧义情况会保持原样。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则默认关闭，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

const result = tidy("== Title '' ==", {
    rules: { 'lint/unbalanced-heading-quote': 'on' },
});
// 默认同时开启 style/heading-space，最终输出为 '== Title =='
```

## 示例

### 触发修复

改写前：

```wikitext
== Title '' ==
== Title ''' ==
```

改写后（默认同时启用 `style/heading-space`）：

```wikitext
== Title ==
== Title ==
```

> [!NOTE]
> 若关闭 `style/heading-space` 并仅运行本规则，引号移除后会保留其原有的相邻空格（输出为 `== Title  ==`）。

### 不会触发的边界情况

```wikitext
== ''Title'' ==
== '' Title ==
<nowiki>== Title '' ==</nowiki>
```
