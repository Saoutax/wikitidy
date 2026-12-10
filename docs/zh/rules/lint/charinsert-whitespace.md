---
ruleId: lint/charinsert-whitespace
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/charinsert-whitespace`

## 规则说明

移除多行 `<charinsert>` 扩展标签内内容行之间换行符两侧的多余空白字符。

## 设计动机与安全边界

`<charinsert>` 按空白切分待插入字符项，多行内容之间换行符两侧的多余空白（即上一行行尾与下一行行首的空白）不产生有效字符项，移除后不改变渲染输出；首行前导与末行尾随空白会保持原样。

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

```ts
import { tidy } from 'wikitidy';

const input = '<charinsert>\n  a  \n  b  \n</charinsert>';
const result = tidy(input, { categories: { lint: 'on' } });
// result.code === '<charinsert>\n  a\nb  \n</charinsert>'
```

### 不会触发的边界情况

```ts
import { tidy } from 'wikitidy';

// 单行内容或位于受保护上下文中的 <charinsert> 保持原样
tidy('<charinsert>a b</charinsert>', { categories: { lint: 'on' } });
tidy('<nowiki><charinsert>\n  a  \n  b  \n</charinsert></nowiki>', {
    categories: { lint: 'on' },
});
```
