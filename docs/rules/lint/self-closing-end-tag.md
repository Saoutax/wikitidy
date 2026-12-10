---
ruleId: lint/self-closing-end-tag
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/self-closing-end-tag`

## Rule Details

Fixes obvious syntax errors in wikitext where a closing tag also has a self-closing slash (for example, fixing `</b/>` to `</b>`).

## Motivation & Safety

Tags like `</b/>` contain both a leading closing slash (`/`) and a trailing self-closing slash (`/>`), making it unambiguously a mistyped closing tag that can be safely fixed to `</b>`.

By contrast, self-closing non-void tags without a leading slash—such as `<b/>` or `<span/>`—can have multiple possible intended meanings depending on context (opening a tag, closing a tag, or removing it altogether). This rule **intentionally leaves them unchanged** to avoid altering rendering semantics without sufficient context.

Void element tags written as `</hr/>` or `</br/>` are also left unchanged so they are not mistakenly turned into opening tags that insert extra elements when rendered.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category
tidy('<b>bold</b/>', {
    categories: { lint: 'on' },
});

// Option 2: Enable this rule individually
tidy('<b>bold</b/>', {
    rules: { 'lint/self-closing-end-tag': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
<b>bold</b/>
```

After:

```wikitext
<b>bold</b>
```

### Edge Cases Not Triggered

```wikitext
<b/>
<span/>
</hr/>
</br/>
<nowiki><b>bold</b/></nowiki>
```
