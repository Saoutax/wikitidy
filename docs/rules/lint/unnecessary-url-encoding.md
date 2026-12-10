---
ruleId: lint/unnecessary-url-encoding
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/unnecessary-url-encoding`

## Rule Details

Decodes unnecessary percent-encoding in internal link targets and file `link=` parameters (for example, decoding `[[Foo%20Bar]]` to `[[Foo Bar]]`).

## Motivation & Safety

Only percent-encoding that does not affect link parsing is decoded. Characters that must remain percent-encoded in wikitext link syntax—such as `%21`, `%3C`, `%3E`, `%5B`, `%5D`, `%7B`, `%7C`, and `%7D`—are automatically preserved.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category
tidy('[[Foo%20Bar]]', {
    categories: { lint: 'on' },
});

// Option 2: Enable this rule individually
tidy('[[Foo%20Bar]]', {
    rules: { 'lint/unnecessary-url-encoding': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
[[Foo%20Bar]]
```

After:

```wikitext
[[Foo Bar]]
```

### Edge Cases Not Triggered

```wikitext
[[Foo%5BBar%5D]]
[[Foo%7CBar]]
<nowiki>[[Foo%20Bar]]</nowiki>
```
