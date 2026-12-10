---
ruleId: hygiene/duplicate-image-option
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/duplicate-image-option`

## 规则说明

移除文件嵌入（`[[File:...]]`）、图库（`<gallery>`）与图像映射（`<imagemap>`）中重复出现且语义完全等价的内置图片选项，保留首次出现并移除后续重复项。

## 设计动机与安全边界

在 MediaWiki 文件嵌入、图库项与图像映射中，多次重复书写相同的内置选项（如 `|thumb|thumb`、`|right|right`、`|200px|200px` 或同一选项的不同本地化别名如 `|thumbnail|thumb`）不会改变最终渲染效果，但会增加维护噪音并触发重复图片选项类检查告警。

本规则依据调用方为 `wikiparser-node` 提供的 `Parser.config` 动态识别所有内置图片选项及其本地化同义别名（例如 `thumbnail` 与 `thumb`、`200px` 与 `200像素`、`upright=1.5` 与 `upright 1.5`），在不改变渲染语义的前提下，对无冲突且完全等价的重复选项**保留首次出现（含原有写法与外侧空白）、移除后续重复项**。

以下情况会**自动跳过**：

1. **图注与未知/无效选项**：跳过普通图注（即便多段图注文本相同）以及未识别或当前上下文不支持的选项（例如 `<gallery>` 中的 `thumb`、`200px` 等无效选项）。
2. **同名不同值冲突**：同一选项出现多个不同取值时整组跳过，绝不擅自二选一（如 `|100px|200px`、`|200px|100px|200px`、`|alt=a|alt=b`、`|link=A|link=B`、`|upright|upright=0.75`）。
3. **互斥选项组冲突**：框架组（`thumb`/`thumbnail`、`thumb=...`、`frame`/`framed`、`frameless`）、水平对齐组（`left`、`right`、`center`、`none`）或垂直对齐组（`baseline`、`sub`、`super`、`top`、`text-top`、`middle`、`bottom`、`text-bottom`）内出现多个不同选项时（如 `|left|right|left`、`|thumb|frame|thumb`），该互斥组整组跳过。
4. **带值选项的严格等价校验**：带值选项仅在全部重复项均为纯文本且去除首尾空白后字面量完全一致时才去重（允许 `link=`、`alt=` 等空值完全相同时去重）；包含模板、魔术字、模板参数、HTML 注释、嵌入控制标签（`<noinclude>` / `<includeonly>` / `<onlyinclude>`）或其他行内语法/标签的带值选项会跳过，尾随多余 `px` 的畸形宽度（如 `200pxpx`）亦跳过。
5. **重复区间内夹杂动态兄弟选项**：若某选项首次与末次重复出现之间夹杂含模板、魔术字、模板参数或嵌入控制标签的参数（如 `[[File:Example.png|200px|{{{size|}}}|200px]]`），为避免中间动态内容展开为覆盖性选项后改变生效顺序，保守跳过该选项去重；位于重复区间之外的动态内容（如末尾图注中的模板）不受影响。
6. **受保护上下文**：自动跳过 `<nowiki>`、`<pre>`（含 `<pre format="wikitext">`）、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释内部。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 hygiene 分类
tidy('[[File:Example.png|thumb|thumb|说明]]', {
    categories: { hygiene: 'on' },
});

// 方式二：单独启用本规则
tidy('[[File:Example.png|thumb|thumb|说明]]', {
    rules: { 'hygiene/duplicate-image-option': 'on' },
});
```

> [!NOTE]
> 内置图片选项及其本地化同义别名读取自调用方配置给 `wikiparser-node` 的 `Parser.config`（调用 `tidyAst()` 时同步遵循已解析文档绑定的配置）。如需适配特定维基站点的本地化选项别名，请在解析前正确配置 `Parser.config`。

## 示例

### 触发去重

改写前：

```wikitext
[[File:Example.png|thumb|thumb]]
[[File:Example.png|right|right|说明]]
[[File:Example.png|200px|200px]]
[[File:Example.png|frameless|border|frameless]]
[[File:Example.png|thumbnail|thumb|200px|200像素]]

<gallery>
File:Example.png|alt=示例|alt=示例|图注
</gallery>

<imagemap>
File:Example.png|thumb|200px|thumb|200px|说明
default [[首页]]
</imagemap>
```

改写后：

```wikitext
[[File:Example.png|thumb]]
[[File:Example.png|right|说明]]
[[File:Example.png|200px]]
[[File:Example.png|frameless|border]]
[[File:Example.png|thumbnail|200px]]

<gallery>
File:Example.png|alt=示例|图注
</gallery>

<imagemap>
File:Example.png|thumb|200px|说明
default [[首页]]
</imagemap>
```

### 不会触发的边界情况

```wikitext
[[File:Example.png|left|right]]
[[File:Example.png|left|right|left]]
[[File:Example.png|100px|200px]]
[[File:Example.png|200px|100px|200px]]
[[File:Example.png|thumb|frame]]
[[File:Example.png|alt=a|alt=b]]
[[File:Example.png|link=A|link=B]]
[[File:Example.png|upright|upright=0.75]]
[[File:Example.png|说明1|说明2]]
[[File:Example.png|alt={{T}}|alt={{T}}]]
[[File:Example.png|200px|{{{size|}}}|200px]]
<nowiki>[[File:Example.png|thumb|thumb]]</nowiki>
```
