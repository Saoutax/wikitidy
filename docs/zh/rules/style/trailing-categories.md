---
ruleId: style/trailing-categories
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/trailing-categories`

## 规则说明

将页面顶层的分类统一移动到页面末尾；若配置了 `langlinkPrefixes`，同时将匹配的跨语言链接移动到分类之后的最末尾。各类链接均保持原有相对顺序。

## 设计动机与安全边界

1. **跨语言链接需显式配置前缀**：默认仅移动分类；传入 `langlinkPrefixes` 后才会移动对应前缀的跨语言链接，并自动跳过带前导冒号的可见内部链接（如 `[[:en:Foo]]`）和带显示文本的链接（如 `[[en:Foo|文本]]`）。
2. **仅处理顶层链接**：跳过模板、表格、`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`、HTML 注释内部以及行首空格预格式化行中的链接；`{{DEFAULTSORT:...}}` 保持原位不动。
3. **模板页整页跳过**：包含 `<noinclude>`、`<includeonly>` 或 `<onlyinclude>` 的页面整页跳过，避免破坏模板嵌入时的空白与布局。
4. **语法与空白保护**：混合行首（含仅前置 HTML 注释）的分类或跨语言链接若移走后会露出 MediaWiki 行首块级语法（如 `*`、`#`、`;`、`:`、`=`、`----`、`{|`）或任意非纯文本语法（如模板、解析器函数、链接、标签等），或移走后可能形成标题、拼接行内语法（如 `==文本==[[Category:A]]`），则保留受影响的链接不动，避免改变渲染语义；带前导空格的空白行同样保留。
5. **相对顺序与文末未闭合保护**：若某条分类或跨语言链接因位于受保护位置而留在原位，其前面的同类链接也会保持原位以维持相对顺序；页面结束于未闭合的注释或表格时整页跳过。

## 示例

### 默认模式

改写前：

```wikitext
[[Category:A]]
正文内容
[[Category:B]]
```

改写后：

```wikitext
正文内容

[[Category:A]]
[[Category:B]]
```

### 单行分类与跨语言链接

```ts
import { tidy } from 'wikitidy';

const result = tidy('[[en:Foo]]\n正文内容\n[[Category:A]]\n[[ja:Bar]]\n[[Category:B]]', {
    rules: {
        'style/trailing-categories': [
            'on',
            {
                categoryStyle: 'inline',
                langlinkPrefixes: ['en', 'ja'],
            },
        ],
    },
});
// result.code === '正文内容\n\n[[Category:A]][[Category:B]]\n\n[[en:Foo]]\n[[ja:Bar]]'
```

## 配置选项

```ts
export type CategoryStyle = 'multiline' | 'inline';

export interface TrailingCategoriesOptions {
    /** 分类在末尾的排版方式：`'multiline'` 每行一条（默认），`'inline'` 单行紧贴；跨语言链接始终每行一条。 */
    readonly categoryStyle?: CategoryStyle;
    /** 需要一并移至最末的跨语言链接前缀列表（大小写不敏感，如 `['en', 'ja']`），默认为空数组。 */
    readonly langlinkPrefixes?: readonly string[];
    /** 正文与分类之间、分类与跨语言链接之间保留的空行数（`0` 或 `1`），默认为 `1`。 */
    readonly blankLines?: BlankLineCount;
}
```
