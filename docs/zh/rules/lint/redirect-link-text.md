---
ruleId: lint/redirect-link-text
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/redirect-link-text`

## 规则说明

移除重定向目标链接中无用的显示文本（例如将 `#REDIRECT [[Target|Display]]` 修复为 `#REDIRECT [[Target]]`）。

## 设计动机与安全边界

MediaWiki 在处理重定向页时会完全忽略管道符后的显示文本，移除后不改变跳转与渲染语义；普通内部链接的显示文本不会被修改。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类
tidy('#REDIRECT [[Target|Display]]', {
    categories: { lint: 'on' },
});

// 方式二：单独启用本规则
tidy('#REDIRECT [[Target|Display]]', {
    rules: { 'lint/redirect-link-text': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
#REDIRECT [[Target|Display]]
```

改写后：

```wikitext
#REDIRECT [[Target]]
```

### 不会触发的边界情况

```wikitext
[[Target|Display]]
<nowiki>#REDIRECT [[Target|Display]]</nowiki>
```
