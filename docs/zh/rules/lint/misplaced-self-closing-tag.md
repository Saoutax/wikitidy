---
ruleId: lint/misplaced-self-closing-tag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `lint/misplaced-self-closing-tag`

## 规则说明

启发式修复同一行内误将行内格式闭合标签写成自闭合标签的笔误（例如将 `<small>文本<small/>` 修复为 `<small>文本</small>`）。

## 设计动机与安全边界

在手写 wikitext 时，经常会出现把闭合标签 `</small>` 误打成 `<small/>` 的情况。在 MediaWiki（RemexHtml）的真实解析语义中，`<small>文本<small/>后续内容` 会将 `<small/>` 视为第二个开始标签，使后续内容继续处于 `<small>` 样式内；改写为 `</small>` 会实质改变后续内容的渲染结果，因此本规则标记为 `unsafe` 且默认关闭（即使开启 `lint` 分类与 `allowUnsafe` 也不会自动启用，需在 `rules` 中显式开启）。

为将误伤降至最低，本规则仅在同时满足以下条件时触发：

- 仅针对无属性（含仅空白，如 `<small/>`、`<small />`）的常见成对行内格式标签（如 `small`、`big`、`b`、`strong`、`i`、`em`、`u`、`s`、`del`、`ins`、`code`、`sub`、`sup` 等），自动排除 `br`、`hr`、`wbr` 等合法空元素，以及 `div`、`span`、`p`、`td`、`tr` 等可能被用作空占位符的容器标签；
- 同一语法层级（不跨模板、标签等容器边界）且**不跨换行符**，前面恰好存在 1 个同名未闭合开始标签；
- 当前自闭合标签之后同一行内不再存在同名合法闭合标签 `</tag>`；
- 自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 等扩展标签、HTML 注释以及 `<includeonly>`、`<noinclude>`、`<onlyinclude>` 等嵌入控制标签内部。

## 启用方式

```ts
import { tidy } from 'wikitidy';

tidy('《广州民国日报》<br/><small>第一百六四号（新闻报道）<small/>', {
    rules: { 'lint/misplaced-self-closing-tag': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
《广州民国日报》<br/><small>第一百六四号（新闻报道）<small/>
```

改写后：

```wikitext
《广州民国日报》<br/><small>第一百六四号（新闻报道）</small>
```

### 不会触发的边界情况

```wikitext
<small/>
<div>文本<div/>
<small>文本<small class="note"/>
<small>第一行
第二行<small/>
<small><small>嵌套<small/>
<small>前段<small/>后段</small>
<nowiki><small>文本<small/></nowiki>
```
