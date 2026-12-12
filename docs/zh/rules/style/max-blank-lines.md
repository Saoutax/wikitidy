---
ruleId: style/max-blank-lines
category: style
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/max-blank-lines`

## 规则说明

限制顶层正文中的连续空行数，默认最多保留 1 个空行（即 2 个连续换行符），不足上限时不补空行。

## 设计动机与安全边界

折叠多余空行便于阅读长文源码，但可能影响页面渲染间距：

1. **默认关闭（`unsafe`）**：在 MediaWiki 中，连续 2 个及以上空行可能渲染出额外的空段落或换行（如 `<p><br /></p>`）。若需保留此类间距，请勿启用本规则。
2. **仅处理顶层正文**：跳过模板、解析器函数、链接、表格、扩展标签（如 `<nowiki>`、`<pre>`、`<ref>`、`<gallery>`）与 HTML 注释内部。
3. **保留首尾与缩进**：保留文档首尾留白与行首缩进；含空格或制表符的行会中断空行计数（若同时启用 `style/trailing-whitespace`，其清空后的纯空白行也会参与折叠）。
4. **与间距规则配合**：保留 `style/heading-blank-lines` 与 `style/trailing-categories` 设置的间距，同时限制相邻标题间的多余空行。

## 示例

### 默认模式（`max: 1`）

```ts
import { tidy } from 'wikitidy';

const result = tidy('A\n\n\nB', {
    rules: {
        'style/max-blank-lines': 'on',
    },
});
// result.code === 'A\n\nB'
```

### 自定义空行上限

```ts
import { tidy } from 'wikitidy';

const result = tidy('A\n\n\n\n\nB', {
    rules: {
        'style/max-blank-lines': ['on', { max: 2 }],
    },
});
// result.code === 'A\n\n\nB'
```

## 配置选项

```ts
export interface MaxBlankLinesOptions {
    /** 顶层正文中允许连续保留的最大空行数，须为正整数，默认为 `1`。 */
    readonly max?: number;
}
```
