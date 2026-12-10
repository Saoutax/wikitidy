---
ruleId: lint/useless-fragment
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/useless-fragment`

## 规则说明

移除分类、文件等非页面链接目标中无效的 `#fragment` 锚点（例如将 `[[Category:Foo#bar]]` 修复为 `[[Category:Foo]]`）。

## 设计动机与安全边界

MediaWiki 在解析分类与文件嵌入时完全忽略目标中的 `#fragment`，移除后不改变渲染与分类语义；普通内部链接的 `#fragment` 有效，不会被本规则修改。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类
tidy('[[Category:Foo#bar]]', {
    categories: { lint: 'on' },
});

// 方式二：单独启用本规则
tidy('[[Category:Foo#bar]]', {
    rules: { 'lint/useless-fragment': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
[[Category:Foo#bar]]
[[File:Example.png#bar]]
```

改写后：

```wikitext
[[Category:Foo]]
[[File:Example.png]]
```

### 不会触发的边界情况

```wikitext
[[Foo#bar]]
[[#bar]]
<nowiki>[[Category:Foo#bar]]</nowiki>
```
