---
规则 ID: lint/invalid-conversion-flag
分类: lint
安全性: unsafe
零配置默认开启: 否
所属分类启用时默认开启: 否
支持 tidyAst: 否
---

# `lint/invalid-conversion-flag`

## 规则说明

将语言转换器（`-{...}-`）中误写为小写的转换标志转换为大写（例如将 `-{h|foo}-` 修复为 `-{H|foo}-`）。

## 设计动机与安全边界

在 MediaWiki 中，语言转换标志区分大小写，小写的 `h`、`a` 等标志原本会被忽略而不生效；转换为大写后会激活对应的转换规则并改变页面渲染输出，因此本规则标记为 `unsafe` 且默认关闭。

此外，本规则会跳过 `<pre>`、`<nowiki>`、`<syntaxhighlight>`、`<math>` 等原文扩展内容内的诊断（其内容逐字显示，应用文本修复会改变原文显示；上游对 `<pre>` 内的转换标志仍会报告诊断）。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则 `defaultEnabled` 为 `false`，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

tidy('-{h|foo}-', {
    rules: { 'lint/invalid-conversion-flag': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
-{h|foo}-
```

改写后：

```wikitext
-{H|foo}-
```

### 不会触发的边界情况

```wikitext
-{H|foo}-
-{x|foo}-
<nowiki>-{h|foo}-</nowiki>
```
