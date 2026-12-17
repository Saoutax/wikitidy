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

Removes redundant attributes in HTML and extension tags, and deduplicates same-name attributes with identical values in wikitext tables.

## Motivation & Safety

- HTML and extension tags: removes duplicate attributes with an empty value or a value shared by another occurrence.
- Wikitext tables (rows, captions, cells): when the same attribute name has the same value everywhere, only the last occurrence is kept. Conflicting values are preserved.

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

Before:

```wikitext
{|
|-example example class="x" class="x"
| Cell content
|}
```

After:

```wikitext
{|
|-example example  class="x"
| Cell content
|}
```

### Edge Cases (Not Triggered)

```wikitext
<span class="a" class="b">x</span>
<nowiki><span id="a" id="a">x</span></nowiki>
{|
|-example example
| class="x" class="y" | Cell content
|}
```
