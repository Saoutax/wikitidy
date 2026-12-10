---
ruleId: style/heading-space
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/heading-space`

## Rule Details

Normalizes ASCII spaces inside MediaWiki wikitext heading equals signs (`=`), using a single space in the default mode (`== Heading ==`) or removing inner spaces in `"never"` mode (`==Heading==`).

Only the outermost leading and trailing whitespace of the heading text is modified; nested comments, `<span>`, `<nowiki>`, or other inner content remain untouched.

## Motivation & Safety

Consistent spacing inside headings improves source readability and keeps diffs clean without changing MediaWiki rendering in normal cases. To preserve semantics, this rule handles the following edge cases conservatively:

1. **Whitespace-only headings**: If a heading contains only whitespace and no other content (such as `== ==`), removing spaces would merge the equals signs (`====`) and break heading syntax, so it is left unchanged. Headings containing only comments (such as `==<!--c-->==`) are formatted normally according to the configuration.
2. **Boundary equals signs in `"never"` mode**: If the heading text itself starts or ends with `=` (such as `== =Heading= ==`), `"never"` mode preserves (or inserts, if needed) a single space so the inner `=` does not merge with the outer heading delimiters and change the heading level.
3. **Protected contexts**: Automatically skips `<nowiki>`, `<pre>` (including `<pre format="wikitext">`), `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.

> [!NOTE]
> Under MediaWiki heading syntax, the heading level is determined by the smaller number of consecutive equals signs on either side. Accordingly, `=== = =` (three `=` on the left and one `=` on the right) is a level-1 heading whose title text is `== = `. In `"never"` mode, a single anti-merging space is still retained adjacent to the text's `=` (normalizing to `= == = =`).

## Examples

### Default Mode (`spacing: 'always'`)

Before:

```wikitext
==Heading==
===   Level 3 Heading   ===
====Lead<!--keep-->====
```

After:

```wikitext
== Heading ==
=== Level 3 Heading ===
==== Lead<!--keep--> ====
```

### Compact Mode (`spacing: 'never'`)

```ts
import { tidy } from 'wikitidy';

const result = tidy('== Heading ==', {
    rules: {
        'style/heading-space': ['on', { spacing: 'never' }],
    },
});
// result.code === '==Heading=='
```

### Edge Cases Not Modified

```wikitext
== ==
<nowiki>==keep==</nowiki>
```

In `"never"` mode, headings with boundary equals signs keep a single anti-merging space:

```wikitext
== =Heading= ==
```

## Options

```ts
export type HeadingSpaceSpacing = 'always' | 'never';

export interface HeadingSpaceOptions {
    /** Spacing strategy. Defaults to `"always"`. */
    readonly spacing?: HeadingSpaceSpacing;
}
```

- `spacing`: `'always' | 'never'` (default `'always'`). Passing any other value throws a `TypeError`.
