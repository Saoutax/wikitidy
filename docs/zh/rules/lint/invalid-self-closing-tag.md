---
ruleId: lint/invalid-self-closing-tag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `lint/invalid-self-closing-tag`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

将 wikitext 中非法自闭合的非 HTML5 空元素标签展开为成对空标签（例如将 `<div style="clear:both" />` 展开为 `<div style="clear:both"></div>`、将 `<span id="anchor" />` 展开为 `<span id="anchor"></span>`），对应 MediaWiki Linter 的 `self-closed-tag` 错误。

## 设计动机与安全边界

在早期 wikitext 中，常可见 `<div style="clear:both" />`、`<span id="anchor" />` 等自闭合写法用于清除浮动或放置锚点。按照现代 HTML5 与 MediaWiki（RemexHtml）解析语义，非空元素（non-void）上的自闭合斜杠会被忽略，导致 `<div />` 实际被解析为未闭合的开始标签，并将后续内容纳入其作用域。展开为 `<div></div>` 会改变后续内容的 DOM 嵌套关系，因此本规则标记为 `unsafe` 且默认关闭（即使开启 `lint` 分类与 `allowUnsafe` 也不会自动启用，需在 `rules` 中显式开启）。

展开时的可见行为与保护边界如下：

- **保留属性与标签大小写**：完整保留原有属性、注释与模板参数，闭合标签与原开始标签的大小写保持一致（例如 `<SPAN class="x" />` 展开为 `<SPAN class="x"></SPAN>`）；仅移除 `/>` 前用于分隔的尾随水平空白，不改动标签内原有换行。
- **跳过合法空元素与灵活标签**：依据当前站点解析配置动态识别并跳过 HTML5 空元素（如 `<br />`、`<hr />`、`<wbr />`、`<meta />`、`<link />`）以及可省略闭合标签的灵活元素（如 `<li />`、`<dt />`、`<dd />`）。
- **跳过 `<p />`**：历史页面中 `<p />` 常被误用作换行或分段占位符，展开为 `<p></p>` 与改写为 `<br />` 存在明显语义歧义，因此一律保持原样。
- **与同类自闭合修复规则分工明确**：
    - 闭合兼自闭合标签（如 `</b/>`、`</div/>`）保持原样，交由 [`lint/self-closing-end-tag`](self-closing-end-tag.md) 处理；
    - 同一行内前面已存在未闭合的同名开始标签时，对无属性（含仅空白）的自闭合标签（如 `<small>文本<small/>`、`<span>文本<span />`）一律跳过不展开，避免将闭合笔误错误展开为 `<small>文本<small></small>`；例如 `<span>前<span id="anchor" />后<span />` 会改写为 `<span>前<span id="anchor"></span>后<span />`（带属性的标签正常展开，末尾无属性标签因行首 `<span>` 仍未闭合而保留原样）。若同时启用 [`lint/misplaced-self-closing-tag`](misplaced-self-closing-tag.md)，常见行内格式标签笔误会先被修正为闭合标签。
- **受保护上下文**：自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释以及 `<includeonly>`、`<noinclude>`、`<onlyinclude>` 等嵌入控制标签内部；`<ref name="a" />` 等扩展标签自身不受影响，但其常规 wikitext 内容区（如 `<ref><span id="a" /></ref>`）内的非法自闭合 HTML 标签会被正常展开。

## 启用方式

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

tidy('<div style="clear:both" /><span id="anchor" />', {
    parserConfig: Parser.getConfig(),
    rules: { 'lint/invalid-self-closing-tag': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
<div style="clear:both" />
<span id="anchor" />
<div/>
<SPAN class="x" />
```

改写后：

```wikitext
<div style="clear:both"></div>
<span id="anchor"></span>
<div></div>
<SPAN class="x"></SPAN>
```

### 不会触发的边界情况

```wikitext
<br />
<hr />
<wbr />
<li />
<dt />
<dd />
<p />
</div/>
<small>文本<small/>
<span>文本<span />
<nowiki><div style="clear:both" /></nowiki>
<!-- <span id="a" /> -->
<ref name="a" />
<includeonly><div style="clear:both" /></includeonly>
```
