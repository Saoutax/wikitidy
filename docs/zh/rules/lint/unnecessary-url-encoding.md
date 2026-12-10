---
ruleId: lint/unnecessary-url-encoding
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/unnecessary-url-encoding`

## 规则说明

解码内部链接目标及文件 `link=` 参数中不必要的百分号编码（例如将 `[[Foo%20Bar]]` 解码为 `[[Foo Bar]]`）。

## 设计动机与安全边界

仅解码不影响链接解析的百分号编码，会自动保留 `%21`、`%3C`、`%3E`、`%5B`、`%5D`、`%7B`、`%7C`、`%7D` 等在 wikitext 链接语法中必须维持编码的字符。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类
tidy('[[Foo%20Bar]]', {
    categories: { lint: 'on' },
});

// 方式二：单独启用本规则
tidy('[[Foo%20Bar]]', {
    rules: { 'lint/unnecessary-url-encoding': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
[[Foo%20Bar]]
```

改写后：

```wikitext
[[Foo Bar]]
```

### 不会触发的边界情况

```wikitext
[[Foo%5BBar%5D]]
[[Foo%7CBar]]
<nowiki>[[Foo%20Bar]]</nowiki>
```
