---
ruleId: hygiene/redundant-template-prefix
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/redundant-template-prefix`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

移除模板调用中冗余的模板命名空间前缀（例如将 `{{Template:Example}}` 化简为 `{{Example}}`），依据当前站点配置动态识别所有模板命名空间别名。

## 设计动机与安全边界

在 MediaWiki 中，`{{...}}` 默认指向模板命名空间，显式写出 `Template:` 或对应的本地化别名通常是多余的。本规则依据站点的模板命名空间别名（包含大小写、下划线/空格变体、多语言及自定义站点别名），以最小改动剥离冗余前缀、冒号及冒号后紧邻的水平空白，并保留原模板名的大小写、下划线、外侧空白、换行与 HTML 注释。

对于带引用修饰符（如 `subst:`、`safesubst:`、`msg:`、`raw:` 及其本地化别名）或带冗余前导冒号（如 `{{:Template:Example}}`）的模板调用，本规则会在保留修饰符本身的前提下同样剥离冗余的模板命名空间前缀。

以下情况会**自动跳过**：

1. **普通调用与其他命名空间**：已省略模板前缀的调用（如 `{{Example}}`）、主命名空间嵌入（如 `{{:Example}}`）、其他命名空间嵌入（如 `{{User:Example}}`、`{{Template talk:Example}}`）以及解析器函数与魔术字（如 `{{#if:...}}`、`{{msgnw:Template:Example}}`、`{{int:Template:Example}}`）。
2. **双前缀与其他命名空间冲突**：剥离前缀后会改变目标命名空间或页面的写法（如 `{{Template:Template:Example}}`、`{{Template:User:Example}}`、`{{Template:Talk:Example}}`）。
3. **主命名空间与子页面路径冲突**：剥离前缀后以 `:`、`/` 或 `../` 开头的写法（如 `{{Template:/sub}}`、`{{Template:&#47;sub}}`）。
4. **魔术字、解析器函数与引用修饰符冲突**：剥离前缀后会触发引用修饰符、解析器函数或魔术字变量的写法（如 `{{Template:PAGENAME}}`、`{{subst:Template:PAGENAME}}`、`{{Template:!}}`、`{{Template:lc:abc}}`、`{{msg:Template:lc:abc}}`、`{{Template:subst:Foo}}`）。已带 `msg:` / `raw:` 修饰符且仅与无冒号魔术字变量同名的调用（如 `{{msg:Template:PAGENAME}}`）仍可安全化简为 `{{msg:PAGENAME}}`。
5. **动态模板名与包含控制标签**：模板名中包含嵌套模板、模板参数或 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 等动态内容（如 `{{Template:{{name}}}}`、`{{Template:{{{1}}}}}`）。
6. **注释截断前缀**：HTML 注释夹在前缀与冒号之间的写法（如 `{{Template<!-- 注释 -->:Example}}`）。
7. **受保护上下文**：自动跳过 `<nowiki>`、`<pre>`（含 `<pre format="wikitext">`）、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释内部。

## 启用方式

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

// 方式一：开启 hygiene 分类
tidy('{{Template:Example|a=1}}', {
    parserConfig: Parser.getConfig(),
    categories: { hygiene: 'on' },
});

// 方式二：单独启用本规则
tidy('{{Template:Example|a=1}}', {
    parserConfig: Parser.getConfig(),
    rules: { 'hygiene/redundant-template-prefix': 'on' },
});
```

> [!NOTE]
> 模板命名空间别名以及魔术字、解析器函数冲突校验均依据 [`parserConfig`](../../configuration.md#站点配置-parserconfig)。调用 `tidyAst()` 时请传入解析该文档所用的同一份配置。

## 示例

### 触发化简

改写前：

```wikitext
{{Template:Example}}
{{template:foo_bar|a=1}}
{{模板:示例}}
{{ Template : Infobox }}
{{subst:Template:Example}}
{{:Template:Example}}
{{Template:Outer|a={{模板:Inner}}}}
```

改写后：

```wikitext
{{Example}}
{{foo_bar|a=1}}
{{示例}}
{{ Infobox }}
{{subst:Example}}
{{Example}}
{{Outer|a={{Inner}}}}
```

### 不会触发的边界情况

```wikitext
{{Example}}
{{:Example}}
{{User:Example}}
{{Template:Template:Example}}
{{Template:User:Example}}
{{Template:/sub}}
{{Template:PAGENAME}}
{{Template:lc:abc}}
{{Template:subst:Foo}}
{{Template:{{name}}}}
{{Template<!-- 注释 -->:Example}}
<nowiki>{{Template:Example}}</nowiki>
```
