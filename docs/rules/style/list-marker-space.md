---
ruleId: style/list-marker-space
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/list-marker-space`

## Rule Details

Normalizes whitespace after list markers (`*`, `#`, and optionally `;` and `:`) to a single ASCII space, skipping empty list items as well as templates, tags, and other protected contexts.

## Motivation & Safety

Keeping a single space after list markers improves source readability and keeps collaborative formatting consistent without changing MediaWiki list rendering:

1. **Definition lists and indentation**: By default, `;` and `:` are also normalized (including the space after the inline `:` separator in `; Term : Definition`). If you prefer not to touch definition lists or talk-page indentation, set `includeDefinition: false` so only `*` and `#` (and mixed markers ending in `*` or `#`, such as `:*`) are formatted.
2. **Skips templates and protected contexts**: List syntax inside templates (`{{...}}`), parser functions, parameters, extension tags (`<nowiki>`, `<pre>`, etc.), and HTML comments is never modified.
3. **Skips empty list items**: A standalone `*` or `#` on a line with no actual content does not have a trailing space appended, avoiding conflicts with `style/trailing-whitespace`.
4. **Keeps nested markers together.** The rule inserts a space after the full sequence of markers, including nested definitions with an inline separator.

## Examples

### Default Mode

Before:

```wikitext
*Item
**   Nested item
#	Ordered item
;Term:Definition
;;;Nested term:Nested definition
```

After:

```wikitext
* Item
** Nested item
# Ordered item
; Term: Definition
;;; Nested term: Nested definition
```

### Handling Only `*` and `#`

```ts
import { tidy } from 'wikitidy';

const result = tidy('*Item\n;Term:Definition', {
    rules: {
        'style/list-marker-space': ['on', { includeDefinition: false }],
    },
});
// result.code === '* Item\n;Term:Definition'
```

## Options

```ts
export interface ListMarkerSpaceOptions {
    /** Whether to also normalize definition-list and indentation markers (`;` and `:`). Defaults to `true`. */
    readonly includeDefinition?: boolean;
}
```
