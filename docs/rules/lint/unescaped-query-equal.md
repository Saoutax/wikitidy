---
规则 ID: lint/unescaped-query-equal
分类: lint
安全性: unsafe
零配置默认开启: 否
所属分类启用时默认开启: 否
支持 tidyAst: 否
---

# `lint/unescaped-query-equal`

## 规则说明

将匿名模板参数中 URL 查询字符串内未转义的 `=` 替换为 `{{=}}`（例如将 `{{cite web|https://example.com?a=1}}` 修复为 `{{cite web|https://example.com?a{{=}}1}}`）。

## 设计动机与安全边界

该修复会改变模板参数的键值解析语义（从错误解析为命名参数变为匿名位置参数），且依赖目标 MediaWiki 站点支持 `{{=}}` 魔术字或模板，因此本规则标记为 `unsafe` 且默认关闭。

**收敛性**：上游诊断每遍 `lint()` 仅修复"当前参数分隔处的一个 `=`"。同一模板参数中含多个未转义 `=` 时（例如 `{{cite web|https://example.com?a=1&b=2}}`），单遍 `tidy()` 只修复其一，需多次执行直至输出收敛（稳定且无损坏）。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

> [!NOTE]
> 本规则 `defaultEnabled` 为 `false`，即使同时开启 `lint` 分类与 `allowUnsafe: true` 也不会自动启用，需在 `rules` 中显式启用。

```ts
import { tidy } from 'wikitidy';

tidy('{{cite web|https://example.com?a=1}}', {
    rules: { 'lint/unescaped-query-equal': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
{{cite web|https://example.com?a=1}}
```

改写后：

```wikitext
{{cite web|https://example.com?a{{=}}1}}
```

### 不会触发的边界情况

```wikitext
{{cite web|url=https://example.com?a=1}}
{{cite web|foo=bar}}
<nowiki>{{cite web|https://example.com?a=1}}</nowiki>
```
