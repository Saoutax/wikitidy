---
ruleId: lint/invalid-image-parameter
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/invalid-image-parameter`

## Rule Details

Removes invalid image parameters, disallowed width parameters, and duplicated `px` units in `<gallery>` or `[[File:...]]` (for example, `[[File:Example.png|frame|100px]]` and `[[File:Example.png|200pxpx]]`).

## Motivation & Safety

In contexts such as `<gallery>`, removing an invalid parameter may delete text that was previously rendered as a caption, changing the page's rendered output. Therefore, this rule is marked as `unsafe` and disabled by default.

> [!NOTE]
> This rule only takes effect when processing plain text with `tidy()` (or `tidier.tidy()`); calling `tidyAst()` skips this rule and emits a message in `warnings`.

## How to Enable

> [!NOTE]
> This rule is disabled by default and will not be enabled automatically even when both the `lint` category and `allowUnsafe: true` are set. Enable it explicitly under `rules`.

```ts
import { tidy } from 'wikitidy';

tidy('[[File:Example.png|frame|100px]]', {
    rules: { 'lint/invalid-image-parameter': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
[[File:Example.png|frame|100px]]
[[File:Example.png|200pxpx]]
```

After:

```wikitext
[[File:Example.png|frame]]
[[File:Example.png|200px]]
```

### Edge Cases (Not Triggered)

```wikitext
[[File:Example.png|thumb|100px]]
<nowiki>[[File:Example.png|frame|100px]]</nowiki>
```
