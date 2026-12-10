---
ruleId: lint/redirect-link-text
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/redirect-link-text`

## Rule Details

Removes unused display text from redirect target links (for example, fixing `#REDIRECT [[Target|Display]]` to `#REDIRECT [[Target]]`).

## Motivation & Safety

MediaWiki completely ignores any display text after the pipe (`|`) on redirect pages, so removing it does not alter redirection or rendering semantics. Display text on regular internal links is left untouched.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category
tidy('#REDIRECT [[Target|Display]]', {
    categories: { lint: 'on' },
});

// Option 2: Enable this rule individually
tidy('#REDIRECT [[Target|Display]]', {
    rules: { 'lint/redirect-link-text': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
#REDIRECT [[Target|Display]]
```

After:

```wikitext
#REDIRECT [[Target]]
```

### Edge Cases Not Triggered

```wikitext
[[Target|Display]]
<nowiki>#REDIRECT [[Target|Display]]</nowiki>
```
