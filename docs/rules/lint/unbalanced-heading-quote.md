---
ruleId: lint/unbalanced-heading-quote
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/unbalanced-heading-quote`

## Rule Details

Removes stray unclosed bold or italic quotes at the end of section headings (for example, fixing `== Title '' ==` to `== Title ==`; when run alone without `style/heading-space`, spaces adjacent to the removed quotes are preserved, producing `== Title  ==`).

## Motivation & Safety

Removing a stray trailing `''` or `'''` alters the literal text rendered in the heading, so this rule is marked `unsafe` and disabled by default. Ambiguous cases where text follows the quotes or where multiple quote groups appear are left unchanged.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

> [!NOTE]
> This rule is disabled by default and is not enabled automatically even when both the `lint` category and `allowUnsafe: true` are enabled; it must be enabled explicitly in `rules`.

```ts
import { tidy } from 'wikitidy';

const result = tidy("== Title '' ==", {
    rules: { 'lint/unbalanced-heading-quote': 'on' },
});
// With style/heading-space enabled by default, the final output is '== Title =='
```

## Examples

### Triggered Fixes

Before:

```wikitext
== Title '' ==
== Title ''' ==
```

After (with `style/heading-space` enabled by default):

```wikitext
== Title ==
== Title ==
```

> [!NOTE]
> If `style/heading-space` is disabled and only this rule runs, removing the quotes preserves their original adjacent spaces (producing `== Title  ==`).

### Edge Cases Not Triggered

```wikitext
== ''Title'' ==
== '' Title ==
<nowiki>== Title '' ==</nowiki>
```
