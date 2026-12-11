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

1. **Headings containing only whitespace or comments** keep their original spacing in both modes. Adding or removing spaces in cases such as `== <!--c--> ==` can change the heading level.
2. **Boundary equals signs**. In `"never"` mode, a heading such as `== =Heading= ==` keeps the spaces next to the inner equals signs to preserve the heading level. An adjacent comment can hide this boundary, so both modes preserve the heading level in cases such as `==<!--a-->==Heading==<!--b-->==`.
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
== <!--keep--> ==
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
