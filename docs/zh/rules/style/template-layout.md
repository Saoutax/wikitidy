---
ruleId: style/template-layout
category: style
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/template-layout`

## 规则说明

为参数数量达到阈值的普通模板执行多行换行与参数分隔符排版，支持固定空格、分隔符起始位置对齐、紧凑三种预设以及黑白名单、额外自定义分隔符（如 `::`）与细粒度空白选项。

## 设计动机与安全边界

1. **按参数数量阈值触发**：默认从 `6` 个参数起进行多行排版（可通过 `minParams` 调整为任意 `>= 1` 的正整数）；参数数量未达阈值的模板保持原样不动。
2. **原生 `=` 始终有效，额外支持自定义分隔符**：MediaWiki 原生 `=` 命名参数始终会被识别与排版；对于部分受站点技术限制使用 `::` 等非标准分隔符的模板，可通过 `customSeparators` 或 `templateCustomSeparators` 额外补充识别，且同一模板内混用 `=` 与自定义分隔符时会统一参与排版与对齐。自定义分隔符不会误匹配嵌套在链接、文件、子模板、HTML 注释或 `<nowiki>` 内部的文本。
3. **匿名参数与 `unsafe` 级别**：在 MediaWiki 中，普通匿名参数及使用自定义分隔符的参数其首尾空白和换行会原样传入模板，改写周边空白可能影响未自行裁剪空白的模板渲染结果，因此本规则标记为 `unsafe` 且默认关闭，须在 `rules` 中显式开启。默认（`allowAnonymous: false`）遇到含普通匿名参数的模板会跳过；开启 `allowAnonymous: true` 后，普通匿名参数独占一行且保留内部空白。
4. **作用域与受保护上下文**：仅处理普通模板（`{{...}}`），排除解析器函数与 `{{#invoke:...}}` 等魔术字；递归排版允许上下文（如正文、`<ref>`、表格单元格、列表项、外层模板参数值、文件说明）中的嵌套模板。自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释、逐行解析标签（`<gallery>`、`<imagemap>`、`<charinsert>`、`<inputbox>`）以及标题、链接目标、外部链接、HTML/表格属性与外层模板名/参数键名中的模板。
5. **保护多行参数值与行首块级语法**：当参数值本身以换行开头（如列表 `*`、定义列表 `;`/`:`、转义表格或章节标题）时，保留该前导换行而不折叠至同行；模板名与参数中的 HTML 注释保持完整；含多行键名的模板保守跳过。

## 示例

### 默认模式（`spaced`）

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Example|a=1|bc=2}}', {
    rules: {
        'style/template-layout': ['on', { minParams: 2 }],
    },
});
```

改写后：

```wikitext
{{Example
|a = 1
|bc = 2
}}
```

### 嵌套模板缩进

每个符合排版条件的祖先模板增加 `nestedIndent` 个空格（默认 `2`）。被排除或未达到 `minParams` 的模板不计入层级，其内部符合条件的模板仍会排版。设为 `0` 可恢复各层相同的缩进。

`pipeIndent` 只增加管道符前的基础缩进。独占一行的 `}}` 只使用层级缩进。若 `closingNewline` 为 `false`，`}}` 仍紧跟末参。以下示例使用 `pipeIndent: 1`。

```ts
import { tidy } from 'wikitidy';

tidy('{{Outer|a=1|b={{Inner|x=2|y=3}}}}', {
    rules: {
        'style/template-layout': ['on', { minParams: 2, pipeIndent: 1, nestedIndent: 2 }],
    },
});
```

```wikitext
{{Outer
 |a = 1
 |b = {{Inner
   |x = 2
   |y = 3
  }}
}}
```

### 对齐分隔符起始位置（`aligned`）

默认按东亚视觉列宽对齐（全角与 CJK 字符计 2 列，半角计 1 列）：

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Infobox|名称=测试|name=test|a=1}}', {
    rules: {
        'style/template-layout': ['on', { minParams: 2, style: 'aligned' }],
    },
});
```

改写后：

```wikitext
{{Infobox
|名称 = 测试
|name = test
|a    = 1
}}
```

### 黑白名单与自定义分隔符（`::`）

同一模板内可同时混用原生 `=` 与自定义分隔符 `::` 并统一对齐：

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Infobox|a=1|long::2|中文=3}}', {
    rules: {
        'style/template-layout': [
            'on',
            {
                minParams: 2,
                style: 'aligned',
                include: ['Infobox', /^Navbox/],
                exclude: ['Navbox_draft'],
                templateCustomSeparators: {
                    Infobox: ['::'],
                },
            },
        ],
    },
});
```

改写后：

```wikitext
{{Infobox
|a    = 1
|long :: 2
|中文 = 3
}}
```

### 细粒度空白与缩进控制

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Example|a=1|bc=2}}', {
    rules: {
        'style/template-layout': [
            'on',
            {
                minParams: 2,
                style: 'aligned',
                pipeIndent: 2,
                spaceAfterPipe: true,
                spaceBeforeSeparator: 2,
                spaceAfterSeparator: 2,
                closingNewline: false,
            },
        ],
    },
});
```

改写后：

```wikitext
{{Example
  | a   =  1
  | bc  =  2}}
```

## 配置选项

```ts
export type TemplateLayoutStyle = 'spaced' | 'aligned' | 'compact';

export type TemplateKeyWidthMode = 'east-asian' | 'code-point';

export type TemplateMatcher = string | RegExp;

export interface TemplateLayoutOptions {
    /**
     * 触发多行排版的最小参数总数（含匿名参数，须为 `>= 1` 的整数），默认为 `6`。
     * 参数数少于该阈值的模板保持原样不动。
     */
    readonly minParams?: number;
    /**
     * 排版格式预设，默认为 `'spaced'`：
     * - `'spaced'`：分隔符前后默认各 1 个空格（`|a = 1`）；
     * - `'aligned'`：按模板内最长键名对齐分隔符起始位置（`|a  = 1` / `|bc = 2`）；
     * - `'compact'`：分隔符前后默认无空格（`|a=1`）。
     *
     * 可通过 `spaceBeforeSeparator` / `spaceAfterSeparator` 覆写预设默认空格数。
     */
    readonly style?: TemplateLayoutStyle;
    /**
     * 对齐模式下参数键名宽度的计算口径，默认为 `'east-asian'`
     * （CJK 与全角字符计 2 列、半角计 1 列）；也可切换为 `'code-point'`。
     */
    readonly keyWidthMode?: TemplateKeyWidthMode;
    /**
     * 允许参与排版的模板白名单；为空或未指定时不限制。
     * 与 `exclude` 同时配置时，仅排版「命中 `include` 且未命中 `exclude`」的模板。
     */
    readonly include?: readonly TemplateMatcher[];
    /** 排除排版的模板黑名单；优先于 `include` 生效。 */
    readonly exclude?: readonly TemplateMatcher[];
    /**
     * 除原生 `=` 之外额外识别的全局键值分隔符列表（如 `['::']`），默认为空数组。
     * 原生 `=` 参数始终生效，分隔符不得包含空白、`=` 或 `|`。
     */
    readonly customSeparators?: readonly string[];
    /**
     * 按模板名单独覆写额外自定义分隔符（键为模板名，按当前站点规则规范化；
     * 值为单个分隔符或分隔符数组，传入空数组 `[]` 可为特定模板关闭全局 `customSeparators`）。
     */
    readonly templateCustomSeparators?: Readonly<Record<string, string | readonly string[]>>;
    /**
     * 是否允许包含普通匿名参数的模板参与排版，默认为 `false`。
     * 为 `false` 时跳过含普通匿名参数的模板；为 `true` 时普通匿名参数独占一行且保留内部空白。
     */
    readonly allowAnonymous?: boolean;
    /** 管道符前的基础缩进空格数，须为非负整数，默认为 `0`。 */
    readonly pipeIndent?: number;
    /** 每层符合排版条件的祖先模板增加的缩进空格数，须为非负整数，默认为 `2`。 */
    readonly nestedIndent?: number;
    /** 管道符 `|` 后是否保留单个空格（对普通匿名参数不生效），默认为 `false`。 */
    readonly spaceAfterPipe?: boolean;
    /**
     * 分隔符前的空格数（须为 `>= 0` 的整数）；在 `'aligned'` 模式下表示最长键名与分隔符之间的最小间隔。
     * 未指定时随 `style` 取默认值：`'compact'` 为 `0`，`'spaced'` 与 `'aligned'` 为 `1`。
     */
    readonly spaceBeforeSeparator?: number;
    /**
     * 分隔符后的空格数（须为 `>= 0` 的整数）。
     * 未指定时随 `style` 取默认值：`'compact'` 为 `0`，`'spaced'` 与 `'aligned'` 为 `1`。
     */
    readonly spaceAfterSeparator?: number;
    /** 参数值为空时是否在分隔符后保留 `spaceAfterSeparator` 个尾随空格，默认为 `false`。 */
    readonly trailingSpaceOnEmptyValue?: boolean;
    /** 模板结束符 `}}` 是否独占一行，默认为 `true`（为 `false` 时紧贴最后一个参数末尾）。 */
    readonly closingNewline?: boolean;
}
```
