---
ruleId: style/redirect-syntax
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/redirect-syntax`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

将 MediaWiki 重定向页中本地化、非全大写或含可选冒号及非标准空白的重定向前缀（如 `#重定向 [[目标]]`、`#重新導向:[[目標]]`、`#redirect  [[Target]]`、`＃リダイレクト\n[[目標]]`）统一规范化为标准的 `#REDIRECT `（全大写、无冒号、与目标链接间保留单个空格）。

## 设计动机与安全边界

MediaWiki 在多语言维基中允许使用本地化重定向关键词、大小写变体、可选半角冒号以及任意空白分隔符；统一为标准 `#REDIRECT ` 可提升跨语言与多人协作场景下的源码一致性与可读性：

1. **统一标准前缀**：
    - 将本地化重定向关键词与全角写法转为标准英文全大写 `#REDIRECT`（如 `#重定向 [[目标]]` → `#REDIRECT [[目标]]`、`#重新導向 [[目標]]` → `#REDIRECT [[目標]]`、`＃リダイレクト [[目標]]` → `#REDIRECT [[目標]]`）；
    - 将英文大小写变体统一为全大写（如 `#redirect [[Target]]`、`#Redirect [[Target]]` → `#REDIRECT [[Target]]`）；
    - 移除重定向关键词后的可选半角冒号 `:`，并将关键词与 `[[` 之间的空白统一为单个 ASCII 空格（如 `#重定向:[[目标]]`、`#REDIRECT[[Target]]`、`#REDIRECT\n[[Target]]` → `#REDIRECT [[目标]]`）。
2. **尊重当前站点配置**：仅改写当前站点配置识别为合法重定向的内容；若自定义站点未启用英文 `#redirect` 魔术字，则保守跳过，避免破坏重定向功能。
3. **最小作用范围**：仅改写重定向关键词至目标链接 `[[` 之间的前缀，保留重定向标记前的原有前导空白/空行，以及目标链接和其后的分类、状态开关等原有内容；如需一并移除重定向链接中无效的显示文本，可配合启用 [`lint/redirect-link-text`](../lint/redirect-link-text.md)。
4. **受保护与非重定向语境**：不会改写位于正文非首行、`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释、`<includeonly>` 或模板参数中的重定向字样，也不会改写使用全角冒号或目标无效的非法写法。
5. **默认关闭**：不同维基社区对 `#重定向`、`#転送` 或 `#Redirect` 等写法可能存在既有习惯，本规则在零配置下默认关闭，须在 `rules` 中显式开启。本规则无额外配置选项。

## 示例

### 触发规范化

改写前：

```wikitext
#重定向 [[目标页面]]
```

改写后：

```wikitext
#REDIRECT [[目标页面]]
```

带可选冒号、大小写或非标准空白的前缀：

```wikitext
#重新導向:[[目標頁面]]
#redirect  [[Target]]
＃リダイレクト
[[目標ページ]]
```

分别改写为：

```wikitext
#REDIRECT [[目標頁面]]
#REDIRECT [[Target]]
#REDIRECT [[目標ページ]]
```

### 不会触发的边界情况

```wikitext
#REDIRECT [[目标页面]]
#重定向：[[目标页面]]
正文段落
#重定向 [[目标页面]]
<nowiki>#重定向 [[目标页面]]</nowiki>
<!-- #重定向 [[目标页面]] -->
```

### 启用方式

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('#重定向:[[目标页面]]', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/redirect-syntax': 'on',
    },
});
// result.code === '#REDIRECT [[目标页面]]'
```
