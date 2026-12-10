---
ruleId: lint/unescaped-query-equal
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/unescaped-query-equal`

## Rule Details

Replaces unescaped `=` characters inside URL query strings in unnamed template parameters with `{{=}}` (for example, fixing `{{cite web|https://example.com?a=1}}` to `{{cite web|https://example.com?a{{=}}1}}`).

## Motivation & Safety

This fix changes how the template parameter is parsed (from being mistakenly parsed as a named parameter to an unnamed positional parameter) and relies on the target MediaWiki wiki supporting the `{{=}}` magic word or template. Therefore, this rule is marked `unsafe` and disabled by default.

**Convergence**: When a single template parameter contains multiple unescaped `=` characters (for example, `{{cite web|https://example.com?a=1&b=2}}`), a single `tidy()` call only fixes the first `=` currently acting as the parameter separator; repeated runs are required until the output converges.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

> [!NOTE]
> This rule is disabled by default and is not enabled automatically even when both the `lint` category and `allowUnsafe: true` are enabled; it must be enabled explicitly in `rules`.

```ts
import { tidy } from 'wikitidy';

tidy('{{cite web|https://example.com?a=1}}', {
    rules: { 'lint/unescaped-query-equal': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
{{cite web|https://example.com?a=1}}
```

After:

```wikitext
{{cite web|https://example.com?a{{=}}1}}
```

### Edge Cases Not Triggered

```wikitext
{{cite web|url=https://example.com?a=1}}
{{cite web|foo=bar}}
<nowiki>{{cite web|https://example.com?a=1}}</nowiki>
```
