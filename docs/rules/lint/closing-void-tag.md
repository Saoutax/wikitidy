---
ruleId: lint/closing-void-tag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/closing-void-tag`

## Rule Details

Fixes HTML void elements (such as `br`, `hr`, and `wbr`) mistakenly written as closing tags (`</br>`, `</br/>`, `</hr>`, `</hr/>`, `</wbr>`, `</wbr/>`) by removing the leading closing slash so they become opening tags (`<br>`, `<br/>`, `<hr>`, `<hr/>`, `<wbr>`, `<wbr/>`).

## Motivation & Safety

HTML void elements cannot wrap content and have no closing tag syntax. In wikitext, forms like `</br>` or `</hr/>` are invalid.

- While `</br>` is already rendered as `<br>` by HTML5 / MediaWiki parsers, closing forms of other void elements such as `</hr>` or `</wbr>` are ignored during rendering. Converting them into `<hr>` or `<wbr>` inserts a new element into the rendered output.
- Because of this potential change in rendering semantics, this rule is marked as **`unsafe`** and is **disabled by default**. It must be enabled explicitly in `rules` or together with `allowUnsafe: true` and `categories: { lint: 'on' }`.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category with allowUnsafe
tidy('Line 1</br>Line 2</hr>', {
    categories: { lint: 'on' },
    allowUnsafe: true,
});

// Option 2: Enable this rule individually
tidy('Line 1</br>Line 2</hr>', {
    rules: { 'lint/closing-void-tag': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
Line 1</br>Line 2</br/>Line 3</hr></wbr/>
```

After:

```wikitext
Line 1<br>Line 2<br/>Line 3<hr><wbr/>
```

### Edge Cases Not Triggered

```wikitext
<br>
<br />
<hr/>
<b>bold</b/>
<nowiki>Line 1</br></nowiki>
<!-- </hr> -->
```
