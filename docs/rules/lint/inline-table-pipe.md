---
ruleId: lint/inline-table-pipe
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/inline-table-pipe`

## Rule Details

Replaces `||` inside multiline table cell text with a newline followed by a new cell delimiter (`\n|` for `td`, `\n!` for `th`, and `\n|+` for `caption`).

## Motivation & Safety

Rewriting `||` in cell text as a new cell delimiter directly changes table structure and rendered output. If the cell content intentionally contains literal `||` text, this rule will alter it unexpectedly; therefore, it is marked as `unsafe` and disabled by default. A single `|` appearing in multiline cell text is left unchanged.

> [!NOTE]
> This rule only takes effect when processing plain text with `tidy()` (or `tidier.tidy()`); calling `tidyAst()` skips this rule and emits a message in `warnings`.

## How to Enable

> [!NOTE]
> This rule is disabled by default and will not be enabled automatically even when both the `lint` category and `allowUnsafe: true` are set. Enable it explicitly under `rules`.

```ts
import { tidy } from 'wikitidy';

tidy('{|\n| a\nb || c\n|}', {
    rules: { 'lint/inline-table-pipe': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
{|
| a
b || c
|}
```

After:

```wikitext
{|
| a
b
| c
|}
```

### Edge Cases (Not Triggered)

```wikitext
{|
| a || b
|}
{|
| a
b | c
|}
```
