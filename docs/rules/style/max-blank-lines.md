---
ruleId: style/max-blank-lines
category: style
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/max-blank-lines`

## Rule Details

Limits consecutive blank lines in top-level body text to 1 by default (2 consecutive newline characters), without adding blank lines.

## Motivation & Safety

Collapsing excess blank lines keeps long pages easier to scan, but can alter rendered spacing:

1. **Disabled by default (`unsafe`)**: Two or more consecutive blank lines in MediaWiki can render as extra empty paragraphs or line breaks (such as `<p><br /></p>`). Leave this rule off if you want to preserve that spacing.
2. **Top-level body text only**: Skips templates, parser functions, links, tables, extension tags (`<nowiki>`, `<pre>`, `<ref>`, `<gallery>`, etc.), and HTML comments.
3. **Boundaries and indentation**: Preserves leading/trailing document whitespace and line indentation. Lines containing spaces or tabs interrupt a blank-line run (if `style/trailing-whitespace` is also enabled, cleared whitespace-only lines are collapsed as well).
4. **Cooperation with spacing rules**: Preserves gaps configured by `style/heading-blank-lines` and `style/trailing-categories`, while still capping excess blank lines between adjacent headings.

## Examples

### Default Mode (`max: 1`)

```ts
import { tidy } from 'wikitidy';

const result = tidy('A\n\n\nB', {
    rules: {
        'style/max-blank-lines': 'on',
    },
});
// result.code === 'A\n\nB'
```

### Custom Maximum

```ts
import { tidy } from 'wikitidy';

const result = tidy('A\n\n\n\n\nB', {
    rules: {
        'style/max-blank-lines': ['on', { max: 2 }],
    },
});
// result.code === 'A\n\n\nB'
```

## Options

```ts
export interface MaxBlankLinesOptions {
    /** Maximum consecutive blank lines in top-level body text. Must be a positive integer. Defaults to `1`. */
    readonly max?: number;
}
```
