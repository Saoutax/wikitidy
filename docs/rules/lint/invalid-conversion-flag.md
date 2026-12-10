---
ruleId: lint/invalid-conversion-flag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/invalid-conversion-flag`

## Rule Details

Converts mistakenly lowercased conversion flags in MediaWiki language converter syntax (`-{...}-`) to uppercase (for example, turning `-{h|foo}-` into `-{H|foo}-`).

## Motivation & Safety

In MediaWiki, language conversion flags are case-sensitive: lowercase flags such as `h` and `a` are ignored and have no effect. Converting them to uppercase activates the corresponding conversion rules and changes rendered page output, so this rule is marked as `unsafe` and disabled by default.

In addition, this rule skips content inside protected extension tags such as `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, and `<math>`, as well as HTML comments.

> [!NOTE]
> This rule only takes effect when processing plain text with `tidy()` (or `tidier.tidy()`); calling `tidyAst()` skips this rule and emits a message in `warnings`.

## How to Enable

> [!NOTE]
> This rule is disabled by default and will not be enabled automatically even when both the `lint` category and `allowUnsafe: true` are set. Enable it explicitly under `rules`.

```ts
import { tidy } from 'wikitidy';

tidy('-{h|foo}-', {
    rules: { 'lint/invalid-conversion-flag': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
-{h|foo}-
```

After:

```wikitext
-{H|foo}-
```

### Edge Cases (Not Triggered)

```wikitext
-{H|foo}-
-{x|foo}-
<nowiki>-{h|foo}-</nowiki>
```
