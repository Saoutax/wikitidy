---
ruleId: lint/self-closing-end-tag
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/self-closing-end-tag`

## 规则说明

修复 wikitext 中“既是闭合标签又带有自闭合斜杠”的明显语法错误（例如将 `</b/>` 修复为 `</b>`）。

## 设计动机与安全边界

类似 `</b/>` 的写法同时带有闭合前导斜杠 `/` 与自闭合尾随斜杠 `/>`，语义明确属于误写的闭合标签，可以直接修复为 `</b>`。

而对于 `<b/>`、`<span/>` 等无前导斜杠的自闭合非空元素标签，在不同上下文中可能本意是打开标签、闭合标签或删除标签，存在多种可能解释。本规则会**刻意保持原样**，避免在缺乏上下文时擅自改变渲染语义。

`</hr/>`、`</br/>` 等空元素标签的写法同样保持原样，避免将其误转为开始标签而在渲染中凭空插入元素。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类
tidy('<b>粗体</b/>', {
    categories: { lint: 'on' },
});

// 方式二：单独启用本规则
tidy('<b>粗体</b/>', {
    rules: { 'lint/self-closing-end-tag': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
<b>粗体</b/>
```

改写后：

```wikitext
<b>粗体</b>
```

### 不会触发的边界情况

```wikitext
<b/>
<span/>
</hr/>
</br/>
<nowiki><b>粗体</b/></nowiki>
```
