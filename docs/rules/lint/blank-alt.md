---
ruleId: lint/blank-alt
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/blank-alt`

## Rule Details

Removes empty `alt=` parameters in file embed syntax (for example, turning `[[File:Example.png|alt=]]` into `[[File:Example.png]]`).

## Motivation & Safety

In MediaWiki, explicitly specifying an empty `alt=` outputs `alt=""` (marking the image as decorative for screen readers). Removing `|alt=` may cause the `alt` attribute to fall back to the caption or filename, changing both accessibility attributes and HTML output. For this reason, this rule is marked as `unsafe` and disabled by default.

> [!NOTE]
> This rule only takes effect when processing plain text with `tidy()` (or `tidier.tidy()`); calling `tidyAst()` skips this rule and emits a message in `warnings`.

## How to Enable

> [!NOTE]
> This rule is disabled by default and will not be enabled automatically even when both the `lint` category and `allowUnsafe: true` are set. Enable it explicitly under `rules`.

```ts
import { tidy } from 'wikitidy';

tidy('[[File:Example.png|alt=]]', {
    rules: { 'lint/blank-alt': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
[[File:Example.png|alt=]]
```

After:

```wikitext
[[File:Example.png]]
```

### Edge Cases (Not Triggered)

```wikitext
[[File:Example.png|alt=Description text]]
<nowiki>[[File:Example.png|alt=]]</nowiki>
```
