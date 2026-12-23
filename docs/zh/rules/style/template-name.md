---
ruleId: style/template-name
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/template-name`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

格式化普通模板调用的名称写法，支持首字母大小写、下划线与空格统一、连续分隔符折叠、外侧水平空白修剪以及黑白名单过滤。

## 设计动机与安全边界

- **作用范围**：仅处理普通模板（`{{...}}`），跳过解析器函数、魔术字与 `{{#invoke:...}}`。保留引用修饰符（如 `subst:`）、显式命名空间前缀（如 `Template:`、`:`、`User:`）与 `#fragment` 原样，仅格式化页面主体名（如需移除冗余的 `Template:` 前缀，请配合 `hygiene/redundant-template-prefix`）。
- **大小写限制**：首字母大小写仅作用于 ASCII 字母（`A`–`Z` / `a`–`z`），非 ASCII 字符保持原样；若当前站点配置为首字母大小写敏感，会自动跳过大小写改写。
- **空白修剪**：`trim` 仅移除多余水平空白与主体首尾冗余下划线，保留名称前后的换行与缩进。
- **跳过场景**：动态模板名（外层跳过、内层静态模板仍可格式化）、名称中间夹杂 HTML 注释、改写后会触发魔术字/修饰符或路径冲突的写法，以及 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 与 HTML 注释内部。

## 示例

### 默认配置

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy(wikitext, {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/template-name': 'on',
    },
});
```

改写前：

```wikitext
{{ _cite__web_ |title=Example}}
{{Template:infobox_person
  |name = Alice
}}
{{subst:foo_bar}}
{{über_alles}}
```

改写后：

```wikitext
{{Cite web|title=Example}}
{{Template:Infobox person
  |name = Alice
}}
{{subst:Foo bar}}
{{über alles}}
```

### 自定义选项与黑白名单

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('{{cite_web|title=A}} {{infobox_person|name=B}}', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/template-name': [
            'on',
            {
                exclude: ['cite web'],
                separator: 'underscore',
            },
        ],
    },
});
// result.code === '{{cite_web|title=A}} {{Infobox_person|name=B}}'
```

## 配置选项

```ts
export type TemplateNameFirstLetter = 'upper' | 'lower' | 'preserve';

export type TemplateNameSeparator = 'space' | 'underscore' | 'preserve';

export type TemplateMatcher = string | RegExp;

export interface TemplateNameOptions {
    /** 首字母大小写风格，默认 `'upper'`（仅作用于 ASCII 字母）。 */
    readonly firstLetter?: TemplateNameFirstLetter;
    /** 空格与下划线风格，默认 `'space'`。 */
    readonly separator?: TemplateNameSeparator;
    /** 是否将名称内部连续空格/下划线折叠为单个分隔符，默认 `true`。 */
    readonly collapseSpaces?: boolean;
    /** 是否修剪外侧水平空白与主体首尾冗余下划线（保留换行与缩进），默认 `true`。 */
    readonly trim?: boolean;
    /** 模板白名单，未指定时不限制。 */
    readonly include?: readonly TemplateMatcher[];
    /** 模板黑名单，优先于 `include` 生效。 */
    readonly exclude?: readonly TemplateMatcher[];
}
```
