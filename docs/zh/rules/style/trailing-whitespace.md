---
ruleId: style/trailing-whitespace
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/trailing-whitespace`

## 规则说明

移除 MediaWiki wikitext 行尾、纯空白行以及文档末尾中不影响渲染的 ASCII 空格（` `）与制表符（`\t`）。

## 设计动机与安全边界

行尾多余空格与制表符通常不可见，容易污染源码 diff 且在常规 MediaWiki 渲染中会被忽略。为确保不改变 wikitext 渲染语义或破坏受保护语法，本规则严格遵守以下边界：

1. **仅移除 ASCII 水平空白**：仅移除空格（` `）与制表符（`\t`）；保留 `\u00A0`（不换行空格）、`\u3000`（全角空格）等在 MediaWiki 与 HTML 中不会被折叠的 Unicode 空白字符。
2. **保护缩进 `<pre>` 行**：以 ASCII 空格开头的行（含全空白行）一律跳过并保留其行尾空白——缩进 `<pre>` 块打开后，仅含空格的行会延续 pre 块，清空行首空格会将其拆成两个 pre；仅含制表符的纯空白行不触发 pre，随行尾空白一并清空。
3. **受保护上下文与内部语法**：自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 等扩展标签、HTML 注释、模板调用/解析器函数/参数以及各类标签属性内部，仅处理普通 wikitext 与外层结构（如标题、列表、表格单元格）行尾。

## 示例

### 常规清理

```ts
import { tidy } from 'wikitidy';

const input = '== 标题 ==  \n第一段正文\t \n\t\n* 列表项  ';
const result = tidy(input);
// result.code === '== 标题 ==\n第一段正文\n\n* 列表项'
```

行内的空格和制表符会保留，包括用于对齐的连续空白。例如 `'左侧     右侧\t  '` 只会移除「右侧」之后的空白。

### 不会触发的边界情况

```ts
import { tidy } from 'wikitidy';

// 缩进预格式化行、Unicode 空白与受保护上下文均保持原样
tidy(' 缩进预格式化行  \n'); // ' 缩进预格式化行  \n'
tidy('正文\u00A0\n正文\u3000\n'); // '正文\u00A0\n正文\u3000\n'
tidy('<nowiki>保留行尾空格  </nowiki>'); // '<nowiki>保留行尾空格  </nowiki>'
tidy('<!-- 注释内行尾  -->'); // '<!-- 注释内行尾  -->'
tidy('{{模板|参数值  \n}}'); // '{{模板|参数值  \n}}'
```
