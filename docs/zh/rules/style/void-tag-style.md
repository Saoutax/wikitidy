---
ruleId: style/void-tag-style
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/void-tag-style`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

规范化无属性 HTML 空元素（`br`、`hr`、`wbr`）的书写风格与标签名大小写，支持 `html5`（`<br>`）与 `xhtml`（`<br />`）两种模式。

## 设计动机与安全边界

1. **仅处理无属性、非闭合的空元素**：仅作用于站点识别为空元素的 `br`、`hr`、`wbr` 的开始或自闭合写法（如 `<br>`、`<br/>`、`<br />`、`<BR  />`、`<br\n/>`），并统一将标签名规范为小写；遇到带属性、HTML 注释或模板/参数的标签（如 `<br class="clear" />`、`<br <!-- c --> />`、`<br {{{1|}}} />`）一律跳过。
2. **跳过闭合标签写法**：`</br>`、`</br/>`、`</hr>`、`</wbr>` 等闭合写法不属于样式规范范畴，保持原样以避免改变渲染语义或越界介入语法修复。
3. **自动保护特殊上下文**：跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 等扩展标签以及 HTML 注释内部内容。
4. **默认关闭**：因不同维基站点对 HTML5 与 XHTML 风格存在偏好差异，本规则在零配置下默认关闭，需在 `rules` 中显式开启。

## 示例

### `html5` 模式（默认）

改写前：

```wikitext
第一行<br />第二行<BR/>第三行
<hr/>
长词<Wbr />断点
```

改写后：

```wikitext
第一行<br>第二行<br>第三行
<hr>
长词<wbr>断点
```

### `xhtml` 模式

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const xhtml = tidy('第一行<br>第二行<hr/>第三行<WBR>', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/void-tag-style': ['on', { style: 'xhtml' }],
    },
});
// xhtml.code === '第一行<br />第二行<hr />第三行<wbr />'
```

## 配置选项

```ts
export type VoidTagStyle = 'html5' | 'xhtml';

export interface VoidTagStyleOptions {
    /**
     * 目标书写风格，默认为 `"html5"`：
     * - `"html5"`：规范为 `<br>`、`<hr>`、`<wbr>`；
     * - `"xhtml"`：规范为 `<br />`、`<hr />`、`<wbr />`。
     */
    readonly style?: VoidTagStyle;
}
```
