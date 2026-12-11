---
ruleId: lint/closing-void-tag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/closing-void-tag`

## 规则说明

修复 wikitext 中将 HTML 空元素（void 元素，如 `br`、`hr`、`wbr`）误写为闭合标签的问题（例如 `</br>`、`</br/>`、`</hr>`、`</hr/>`、`</wbr>`、`</wbr/>`），移除前导斜杠使其恢复为开始标签写法（`<br>`、`<br/>`、`<hr>`、`<hr/>`、`<wbr>`、`<wbr/>`）。

## 设计动机与安全边界

HTML 空元素不能包裹内容，本身不存在闭合标签语法；wikitext 中出现 `</br>`、`</hr/>` 等写法均属于语法错误。

- 尽管 `</br>` 在 HTML5 / MediaWiki 解析器中本就会按 `<br>` 渲染，但 `</hr>`、`</wbr>` 等其他空元素的闭合写法在渲染时会被直接忽略，改写为 `<hr>` 或 `<wbr>` 会在页面上凭空插入新元素。
- 由于可能改变渲染语义，本规则标记为 **`unsafe`** 且**默认关闭**，需在 `rules` 中显式启用，或同时开启 `categories: { lint: 'on' }` 与 `allowUnsafe: true`。

> [!NOTE]
> 本规则仅在使用 `tidy()`（或 `tidier.tidy()`）处理纯文本时生效；调用 `tidyAst()` 会跳过本规则并在 `warnings` 中提示。

## 启用方式

```ts
import { tidy } from 'wikitidy';

// 方式一：开启 lint 分类并允许 unsafe 规则
tidy('第一行</br>第二行</hr>', {
    categories: { lint: 'on' },
    allowUnsafe: true,
});

// 方式二：单独启用本规则
tidy('第一行</br>第二行</hr>', {
    rules: { 'lint/closing-void-tag': 'on' },
});
```

## 示例

### 触发修复

改写前：

```wikitext
第一行</br>第二行</br/>第三行</hr></wbr/>
```

改写后：

```wikitext
第一行<br>第二行<br/>第三行<hr><wbr/>
```

### 不会触发的边界情况

```wikitext
<br>
<br />
<hr/>
<b>粗体</b/>
<nowiki>第一行</br></nowiki>
<!-- </hr> -->
```
