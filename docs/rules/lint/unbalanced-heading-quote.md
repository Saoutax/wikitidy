---
规则 ID: lint/unbalanced-heading-quote
分类: lint
安全性: unsafe
零配置默认开启: 否
所属分类启用时默认开启: 否
支持 tidyAst: 否
---

# `lint/unbalanced-heading-quote`

## 规则说明

移除章节标题末尾孤立的未闭合粗体或斜体引号（例如将 `== 标题 '' ==` 修复为 `== 标题  ==`）。

## 设计动机与安全边界

移除标题末尾孤立的 `''` 或 `'''` 会改变标题最终渲染出的字面文本，因此本规则标记为 `unsafe` 且默认关闭。本规则仅使用 `wikiparser-node` 针对 `format-leakage` 提供的 `LintError.fix`；引号后仍有正文或存在多组引号的歧义情况会保持原样。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则 `defaultEnabled` 为 `false`，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

tidy("== Title '' ==", {
    rules: { 'lint/unbalanced-heading-quote': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
== Title '' ==
== Title ''' ==
```

改写后：

```wikitext
== Title  ==
== Title  ==
```

### 不会触发的边界情况

```wikitext
== ''Title'' ==
== '' Title ==
<nowiki>== Title '' ==</nowiki>
```
