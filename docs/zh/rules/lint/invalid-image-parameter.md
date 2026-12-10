---
ruleId: lint/invalid-image-parameter
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/invalid-image-parameter`

## 规则说明

移除 `<gallery>` 或 `[[File:...]]` 中无效的图片参数、不允许出现的宽度参数以及重复的 `px` 单位（例如 `[[File:Example.png|frame|100px]]`、`[[File:Example.png|200pxpx]]`）。

## 设计动机与安全边界

在 `<gallery>` 等上下文中，移除无效参数可能会删除原本被当作图注（caption）渲染的文本，从而改变页面渲染输出，因此本规则标记为 `unsafe` 且默认关闭。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则默认关闭，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

tidy('[[File:Example.png|frame|100px]]', {
    rules: { 'lint/invalid-image-parameter': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
[[File:Example.png|frame|100px]]
[[File:Example.png|200pxpx]]
```

改写后：

```wikitext
[[File:Example.png|frame]]
[[File:Example.png|200px]]
```

### 不会触发的边界情况

```wikitext
[[File:Example.png|thumb|100px]]
<nowiki>[[File:Example.png|frame|100px]]</nowiki>
```
