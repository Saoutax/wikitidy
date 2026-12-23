---
ruleId: hygiene/duplicate-template-arg
category: hygiene
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `hygiene/duplicate-template-arg`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

移除普通模板调用中重复出现的命名参数的较早项并保留最后一项，默认仅在整组参数值源码完全一致时清理，也可通过 `mode: 'last'` 无条件仅保留最后一项。

## 设计动机与安全边界

在 MediaWiki 模板调用中，同一命名参数重复出现时通常由最后一项覆盖前面的值，容易触发重复参数追踪分类并增加维护噪音。不过，较早的重复项有时是写错参数名所致，或包含有意保留的历史信息（尤其在取值不同时），移除它们需要人工核对差异。因此本规则标记为 `unsafe` 且默认关闭（即使开启 `hygiene` 分类并设置 `allowUnsafe: true` 也不会自动启用，须在 `rules` 中显式开启）。

1. **两种去重策略与严格源码比对**：
    - `mode: 'identical'`（默认）：仅当同名参数组内全部参数值的完整源码完全一致（包含空格与换行）时才移除较早项；不展开模板，也不比较渲染结果，因此 `{{T|x=A|x=B|x=A}}` 与 `{{T|x=A|x= A}}` 均保持原样。
    - `mode: 'last'`：丢弃同名参数组中所有较早项并仅保留最后一项，即便前后取值不同或最后一项为空值（例如 `{{T|x=A|x=}}` 会变为 `{{T|x=}}`）。
    - 两种模式下，被保留的最后一项均维持原有源码与位置，其余参数的源码与顺序保持不变。
2. **仅处理普通模板的静态显式非空命名参数**：
    - 仅作用于普通模板调用（`{{...}}`），跳过解析器函数（如 `{{#if:...}}`、`{{#invoke:...}}`）以及 `subst:`、`safesubst:` 替换调用。
    - 参数名区分大小写（`a` 与 `A` 视为不同参数）；跳过空参数名（`|=A`）以及包含模板或参数的动态参数名（`|{{k}}=A`、`|{{{k}}}=A`）。
3. **位置参数与显式数字键保护**：
    - 匿名位置参数始终保持原样。
    - 显式数字键（如 `1=`）仅在当前模板调用中不与位置参数冲突时参与去重；若存在同名位置参数冲突（如 `{{T|1=A|X|1=B}}`），则整组跳过，但同一模板内其他无冲突的数字键或命名参数组仍独立处理。
4. **受保护上下文与注释防丢失**：
    - 自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释内部。
    - 若待删除的较早参数（无论在参数名、参数值还是嵌套模板中）包含 HTML 注释或上述受保护标签，为避免误删注释或受保护内容，该同名参数组整组保留（同一模板内的其他参数组不受影响）；若受保护内容仅位于保留的最后一项中，仍可正常移除更早的重复项。
5. **嵌套模板由内向外处理**：
    - 先对内层嵌套模板去重，再比对外层参数值，因此 `{{T|x={{U|a=1|a=1}}|x={{U|a=1}}}}` 一次整理即可收敛为 `{{T|x={{U|a=1}}}}`。

## 启用方式

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

// 默认模式（'identical'）：仅在同组参数值源码完全一致时去重
tidy('{{T|name=A|name=A}}', {
    parserConfig: Parser.getConfig(),
    rules: { 'hygiene/duplicate-template-arg': 'on' },
});

// 'last' 模式：始终保留最后一项（即使取值不同或最后一项为空）
tidy('{{T|name=A|name=}}', {
    parserConfig: Parser.getConfig(),
    rules: { 'hygiene/duplicate-template-arg': ['on', { mode: 'last' }] },
});
```

## 示例

### `identical` 模式（默认）

改写前：

```wikitext
{{T|name=A|name=A}}
{{T|a=A|b=1|a=B|b=1|a=A}}
{{T|x={{U|a=1|a=1}}|x={{U|a=1}}}}
{{T
| a =X
| b = y
|a=X
}}
```

改写后：

```wikitext
{{T|name=A}}
{{T|a=A|a=B|b=1|a=A}}
{{T|x={{U|a=1}}}}
{{T
| b = y
|a=X
}}
```

### `last` 模式

改写前：

```wikitext
{{T|name=A|name=B}}
{{T|name=A|name=}}
{{T|1=A|X|1=B|2=A|2=B|a=1|a=2}}
{{T|a=A|a=<!--keep--><nowiki>B</nowiki>}}
```

改写后：

```wikitext
{{T|name=B}}
{{T|name=}}
{{T|1=A|X|1=B|2=B|a=2}}
{{T|a=<!--keep--><nowiki>B</nowiki>}}
```

### 不会触发的边界情况

```wikitext
{{T|a=A|a=B|a=A}}
{{T|a=A|a= A}}
{{T|a=A|A=A}}
{{T|=A|=A}}
{{T|{{k}}=A|{{k}}=A}}
{{T|1=A|A|1=A}}
{{T|a=<!--keep-->A|a=<!--keep-->A}}
{{T|a<!--keep-->=A|a=A}}
{{#if:x|a=A|a=A}}
{{subst:T|a=A|a=A}}
<nowiki>{{T|a=A|a=A}}</nowiki>
```

## 配置选项

```ts
export type DuplicateTemplateArgMode = 'identical' | 'last';

export interface DuplicateTemplateArgOptions {
    /**
     * 重复命名参数的去重策略，默认为 `'identical'`：
     * - `'identical'`：仅当同组全部参数值源码完全一致时移除较早项；
     * - `'last'`：丢弃所有较早项并仅保留最后一项，即便取值不同或最后一项为空。
     */
    readonly mode?: DuplicateTemplateArgMode;
}
```
