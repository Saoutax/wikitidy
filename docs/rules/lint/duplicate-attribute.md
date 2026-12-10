---
ruleId: lint/duplicate-attribute
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/duplicate-attribute`

## Rule Details

Removes duplicate attributes in HTML or extension tags that have an empty value or match an earlier value (for example, `<span id="a" id="a">`).

## Motivation & Safety

Only duplicate attributes with an empty value or the exact same value as a preceding attribute are removed. When attributes with the same name have different values, they are left untouched to avoid silently overriding an attribute value.

> [!NOTE]
> This rule only takes effect when processing plain text with `tidy()` (or `tidier.tidy()`); calling `tidyAst()` skips this rule and emits a message in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category
tidy('<span id="a" id="a">x</span>', {
    categories: { lint: 'on' },
});

// Option 2: Enable this rule individually
tidy('<span id="a" id="a">x</span>', {
    rules: { 'lint/duplicate-attribute': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
<span id="a" id="a">x</span>
```

After:

```wikitext
<span  id="a">x</span>
```

### Edge Cases (Not Triggered)

```wikitext
<span class="a" class="b">x</span>
<nowiki><span id="a" id="a">x</span></nowiki>
```
