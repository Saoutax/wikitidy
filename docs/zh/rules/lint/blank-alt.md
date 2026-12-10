---
ruleId: lint/blank-alt
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/blank-alt`

## 规则说明

移除文件嵌入语法中取值为空的 `alt=` 参数（例如将 `[[File:Example.png|alt=]]` 修复为 `[[File:Example.png]]`）。

## 设计动机与安全边界

在 MediaWiki 中，显式指定空的 `alt=` 会输出 `alt=""`（向屏幕阅读器标记为装饰性图片）；移除 `|alt=` 后，`alt` 属性可能回退为图注或文件名，从而改变无障碍属性与 HTML 输出，因此本规则标记为 `unsafe` 且默认关闭。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则默认关闭，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

tidy('[[File:Example.png|alt=]]', {
    rules: { 'lint/blank-alt': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
[[File:Example.png|alt=]]
```

改写后：

```wikitext
[[File:Example.png]]
```

### 不会触发的边界情况

```wikitext
[[File:Example.png|alt=描述文本]]
<nowiki>[[File:Example.png|alt=]]</nowiki>
```
