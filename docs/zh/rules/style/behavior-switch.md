---
ruleId: style/behavior-switch
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/behavior-switch`

> [!NOTE]
> 需要传入 [`parserConfig`](../../configuration.md#站点配置-parserconfig) 才会执行改写。

## 规则说明

将 MediaWiki 状态开关（如 `__notoc__`、`__NOCC__`、`__无目录__`、`＿＿目次＿＿`）统一规范化为半角双下划线与标准英文全大写写法（如 `__NOTOC__`、`__NOCONTENTCONVERT__`、`__TOC__`）。

## 设计动机与安全边界

MediaWiki 中的状态开关存在大小写变体、英文简写、各语言本地化别名以及全角下划线写法，统一为标准英文全大写可提高跨语言与多人协作时的可读性与一致性：

1. **统一标准英文写法**：
    - 将大小写不敏感开关统一为全大写（如 `__notoc__`、`__NoToc__` → `__NOTOC__`）；
    - 将英文简写展开为规范英文全称（如 `__NOCC__` → `__NOCONTENTCONVERT__`，`__NOTC__` → `__NOTITLECONVERT__`）；
    - 将本地化别名与全角下划线写法统一为半角标准英文写法（如 `__无目录__` → `__NOTOC__`、`＿＿目次＿＿` → `__TOC__`、`__隐藏分类__` → `__HIDDENCAT__`、`__消除歧义__` → `__DISAMBIG__`、`__静态重定向__` → `__STATICREDIRECT__`）。
2. **尊重当前站点配置**：依据当前站点已启用的状态开关列表与大小写规则执行映射，仅改写当前站点可识别的合法状态开关。对于自定义站点中不存在英文别名的纯本地化开关，若存在等价半角写法则仅将全角下划线转为半角，否则保持原样。
3. **边界冲突防护**：当全角下划线开关紧邻左侧包含 `__` 的文本且转为半角会导致左侧文本被抢先识别为其他状态开关（例如 `__notoc＿＿目次＿＿`）时，自动保守跳过，避免改变解析结果。
4. **受保护与字面敏感上下文**：自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释、`<includeonly>`，以及模板调用、解析器函数、模板参数、分类排序键与手工字词转换规则内部的内容。
5. **默认关闭**：不同维基站点对本地化写法或英文简写可能存在既有风格约定，本规则在零配置下默认关闭，须在 `rules` 中显式开启。本规则无额外配置选项。

## 示例

改写前：

```wikitext
__notoc__
__nocc__
__无目录__
＿＿目次＿＿
__消除歧义__
#REDIRECT [[目标页面]] __静态重定向__
```

改写后：

```wikitext
__NOTOC__
__NOCONTENTCONVERT__
__NOTOC__
__TOC__
__DISAMBIG__
#REDIRECT [[目标页面]] __STATICREDIRECT__
```

### 启用方式

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('__无目录__\n__nocc__\n＿＿目次＿＿', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/behavior-switch': 'on',
    },
});
// result.code === '__NOTOC__\n__NOCONTENTCONVERT__\n__TOC__'
```
