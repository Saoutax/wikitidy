---
规则 ID: lint/duplicate-attribute
分类: lint
安全性: safe
零配置默认开启: 否
所属分类启用时默认开启: 是
支持 tidyAst: 否
---

# `lint/duplicate-attribute`

## 规则说明

移除 HTML 或扩展标签中空值或与前值相同的重复属性（例如 `<span id="a" id="a">`）。

## 设计动机与安全边界

本规则仅使用 `wikiparser-node` 针对 `no-duplicate` 提供的 `LintError.fix`。当同名属性存在不同取值时，上游仅提供 `suggestions` 而不提供 `fix`，本规则会保持原样以避免擅自覆盖属性取值。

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

### 不会触发的边界情况

```wikitext
<span class="a" class="b">x</span>
<nowiki><span id="a" id="a">x</span></nowiki>
```
