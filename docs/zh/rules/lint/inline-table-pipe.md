---
ruleId: lint/inline-table-pipe
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/inline-table-pipe`

## 规则说明

将表格跨行单元格文本中出现的 `||` 替换为换行后的新单元格分隔符（td 为 `\n|`，th 为 `\n!`，caption 为 `\n|+`）。

## 设计动机与安全边界

将文本中的 `||` 改写为新单元格分隔符会直接改变表格结构与渲染输出，若单元格内容原本有意包含 `||` 文本则会产生误改，因此本规则标记为 `unsafe` 且默认关闭。跨行单元格文本中出现的单个 `|` 会保持原样。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则默认关闭，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

tidy('{|\n| a\nb || c\n|}', {
    rules: { 'lint/inline-table-pipe': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
{|
| a
b || c
|}
```

改写后：

```wikitext
{|
| a
b
| c
|}
```

### 不会触发的边界情况

```wikitext
{|
| a || b
|}
{|
| a
b | c
|}
```
