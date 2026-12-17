---
ruleId: lint/duplicate-attribute
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/duplicate-attribute`

## 规则说明

移除 HTML 和扩展标签中的冗余属性，以及 wikitext 表格中取值相同的重复属性。

## 设计动机与安全边界

- HTML 和扩展标签：移除取值为空或与另一同名项取值相同的重复属性。
- wikitext 表格（行、表题、单元格）：同名属性每一项取值都相同时，仅保留最后一项；取值不一致时保留原样。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类
tidy('<span id="a" id="a">x</span>', {
    categories: { lint: 'on' },
});

// 方式二：单独启用本规则
tidy('<span id="a" id="a">x</span>', {
    rules: { 'lint/duplicate-attribute': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
<span id="a" id="a">x</span>
```

改写后：

```wikitext
<span  id="a">x</span>
```

改写前：

```wikitext
{|
|-example example class="x" class="x"
| 单元格内容
|}
```

改写后：

```wikitext
{|
|-example example  class="x"
| 单元格内容
|}
```

### 不会触发的边界情况

```wikitext
<span class="a" class="b">x</span>
<nowiki><span id="a" id="a">x</span></nowiki>
{|
|-example example
| class="x" class="y" | 单元格内容
|}
```
