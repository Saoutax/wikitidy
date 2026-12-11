---
ruleId: style/list-marker-space
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/list-marker-space`

## 规则说明

规范化列表标记（`*`、`#` 以及可选的 `;`、`:`）后的空白为单个 ASCII 空格，跳过空列表项与模板、标签等受保护上下文。

## 设计动机与安全边界

在列表标记后保留单个空格可提升源码可读性并统一团队协作格式，且不会改变 MediaWiki 的列表渲染语义：

1. **区分定义列表与缩进**：默认同时规范化 `;` 与 `:`（含行内 `; 术语 : 定义` 的分隔符后空格）；若不希望改动定义列表或讨论页缩进，可设置 `includeDefinition: false`，此时仅处理 `*` 与 `#`（以及以 `*`/`#` 结尾的混合标记如 `:*`）。
2. **跳过模板与受保护上下文**：位于模板（`{{...}}`）、解析器函数、参数、扩展标签（`<nowiki>`、`<pre>` 等）以及注释内部的列表语法均不会改写。
3. **跳过空列表项**：单独一行的 `*` 或 `#`（其后无实质内容）不补齐尾随空格，避免与 `style/trailing-whitespace` 冲突。
4. **保留连续的嵌套标记**。即使嵌套定义列表包含行内分隔符，也只在完整行首标记之后补空格。

## 示例

### 默认模式

改写前：

```wikitext
*项目
**   嵌套项目
#	有序项目
;术语:定义
;;;嵌套术语:嵌套定义
```

改写后：

```wikitext
* 项目
** 嵌套项目
# 有序项目
; 术语: 定义
;;; 嵌套术语: 嵌套定义
```

### 仅处理 `*` 与 `#`

```ts
import { tidy } from 'wikitidy';

const result = tidy('*项目\n;术语:定义', {
    rules: {
        'style/list-marker-space': ['on', { includeDefinition: false }],
    },
});
// result.code === '* 项目\n;术语:定义'
```

## 配置选项

```ts
export interface ListMarkerSpaceOptions {
    /** 是否同时规范化定义列表与缩进标记（`;` 与 `:`），默认为 `true`。 */
    readonly includeDefinition?: boolean;
}
```
