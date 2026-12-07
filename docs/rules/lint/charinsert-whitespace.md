---
规则 ID: lint/charinsert-whitespace
分类: lint
安全性: safe
零配置默认开启: 否
所属分类启用时默认开启: 是
支持 tidyAst: 否
---

# `lint/charinsert-whitespace`

## 规则说明

移除多行 `<charinsert>` 扩展标签内各行首尾多余的空白字符。

## 设计动机与安全边界

`<charinsert>` 按空白切分待插入字符项，多行内容之间的行首尾多余空白不产生有效字符项，移除后不改变渲染输出。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类
tidy('<charinsert>\n  a  \n  b  \n</charinsert>', {
    categories: { lint: 'on' },
});

// 方式二：单独启用本规则
tidy('<charinsert>\n  a  \n  b  \n</charinsert>', {
    rules: { 'lint/charinsert-whitespace': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
<charinsert>
  a
  b
</charinsert>
```

改写后：

```wikitext
<charinsert>
  a
b
</charinsert>
```

### 不会触发的边界情况

```wikitext
<charinsert>a b</charinsert>
<nowiki><charinsert>
  a
  b
</charinsert></nowiki>
```
