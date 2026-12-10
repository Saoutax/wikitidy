---
ruleId: style/heading-blank-lines
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/heading-blank-lines`

## 规则说明

规范化顶层章节标题前后的空行数量，默认在标题前保留 1 个空行、标题后不留空行，并对连续相邻标题豁免空行插入。

## 设计动机与安全边界

统一的标题空行布局有助于在长篇 wikitext 中快速定位章节结构，同时避免破坏文档首尾或局部容器内的排版：

1. **默认关闭**：标题空行属于较主观的排版风格，需在配置中显式开启。
2. **仅作用于顶层标题**：仅作用于页面顶层的章节标题，跳过模板参数、表格单元格或标签内部的标题。
3. **首尾与相邻标题豁免**：文档开头（BOF）与末尾（EOF，含标题后直至文档末尾仅剩分类或文末跨语言链接块的情形）不强行调整空行，避免与分类区留白或 `style/trailing-categories` 冲突；默认模式下（`allowConsecutive: true`），紧邻的连续标题之间不强制插空行。`allowConsecutive: false` 时，连续标题间的空行数取 `max(before, after)`——两个标题的配置冲突时以较大值折中（如 `before: 0, after: 1` 时标题间仍有 1 个空行）。
4. **受保护上下文与空白行保护**：`<nowiki>`、`<pre>` 等受保护标签内部及 HTML 注释不会被识别为标题；若标题前后紧邻含行首空格等受保护的水平空白行，会保守跳过调整，避免破坏预格式化上下文或凭空增加多余空行。

## 示例

### 默认模式（`before: 1, after: 0`）

```ts
import { tidy } from 'wikitidy';

const result = tidy('前文\n== 标题 ==\n\n正文', {
    rules: {
        'style/heading-blank-lines': 'on',
    },
});
// result.code === '前文\n\n== 标题 ==\n正文'
```

### 自定义前后空行

```ts
import { tidy } from 'wikitidy';

const result = tidy('== 一级 ==\n=== 二级 ===\n正文', {
    rules: {
        'style/heading-blank-lines': ['on', { before: 1, after: 1, allowConsecutive: false }],
    },
});
// result.code === '== 一级 ==\n\n=== 二级 ===\n\n正文'
```

## 配置选项

```ts
export type BlankLineCount = 0 | 1;

export interface HeadingBlankLinesOptions {
    /** 标题前期望保留的空行数，默认为 `1`。 */
    readonly before?: BlankLineCount;
    /** 标题后期望保留的空行数，默认为 `0`。 */
    readonly after?: BlankLineCount;
    /** 相邻两个标题之间是否豁免空行调整，默认为 `true`。 */
    readonly allowConsecutive?: boolean;
}
```
