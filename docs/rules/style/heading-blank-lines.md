---
ruleId: style/heading-blank-lines
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/heading-blank-lines`

## Rule Details

Normalizes the number of blank lines before and after top-level section headings, keeping 1 blank line before and 0 blank lines after by default, while exempting consecutive adjacent headings from blank-line insertion.

## Motivation & Safety

Consistent blank-line spacing around headings makes long wikitext documents easier to scan while avoiding unintended changes at document boundaries or inside local containers:

1. **Disabled by default**: Blank lines around headings are an opinionated formatting preference and must be explicitly enabled in configuration.
2. **Top-level headings only**: Applies only to top-level section headings on the page, skipping headings inside template parameters, table cells, or tags.
3. **Boundary and consecutive-heading exemptions**: Does not force blank-line adjustments at the beginning of the document (BOF) or at the end of the document (EOF, including when only categories or trailing interlanguage links remain after a heading), preventing conflicts with category spacing or `style/trailing-categories`. In the default mode (`allowConsecutive: true`), blank lines are not forced between immediately consecutive headings. When `allowConsecutive: false`, the blank line count between consecutive headings uses `max(before, after)`—resolving asymmetric settings by choosing the larger value (for example, `before: 0, after: 1` still keeps 1 blank line between headings).
4. **Protected contexts and whitespace-only lines**: Headings inside `<nowiki>`, `<pre>`, and other protected tags or HTML comments are ignored. If a heading is immediately adjacent to a protected horizontal-whitespace line (such as one with leading spaces), adjustment is conservatively skipped to avoid breaking preformatted blocks or introducing extra blank lines.

## Examples

### Default Mode (`before: 1, after: 0`)

```ts
import { tidy } from 'wikitidy';

const result = tidy('Intro\n== Heading ==\n\nBody', {
    rules: {
        'style/heading-blank-lines': 'on',
    },
});
// result.code === 'Intro\n\n== Heading ==\nBody'
```

### Custom Blank Lines Before and After

```ts
import { tidy } from 'wikitidy';

const result = tidy('== Level 1 ==\n=== Level 2 ===\nBody', {
    rules: {
        'style/heading-blank-lines': ['on', { before: 1, after: 1, allowConsecutive: false }],
    },
});
// result.code === '== Level 1 ==\n\n=== Level 2 ===\n\nBody'
```

## Options

```ts
export type BlankLineCount = 0 | 1;

export interface HeadingBlankLinesOptions {
    /** Desired number of blank lines before a heading. Defaults to `1`. */
    readonly before?: BlankLineCount;
    /** Desired number of blank lines after a heading. Defaults to `0`. */
    readonly after?: BlankLineCount;
    /** Whether to exempt consecutive adjacent headings from blank-line adjustment. Defaults to `true`. */
    readonly allowConsecutive?: boolean;
}
```
