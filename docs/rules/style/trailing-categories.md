---
ruleId: style/trailing-categories
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/trailing-categories`

## Rule Details

Moves top-level categories to the end of the page; when `langlinkPrefixes` is configured, also moves matching interlanguage links to the very end after the categories, preserving the original relative order within each group.

## Motivation & Safety

1. **Interlanguage links require explicit prefixes**: Only categories are moved by default. Interlanguage links are moved only when their prefixes are listed in `langlinkPrefixes`, and visible internal links with a leading colon (such as `[[:en:Foo]]`) or links with display text (such as `[[en:Foo|text]]`) are automatically skipped.
2. **Top-level links only**: Skips links inside templates, tables, `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, HTML comments, and leading-space preformatted lines; `{{DEFAULTSORT:...}}` stays in place.
3. **Entire template pages skipped**: Pages containing `<noinclude>`, `<includeonly>`, or `<onlyinclude>` are skipped in full to avoid altering transclusion whitespace and layout.
4. **Syntax and whitespace protection**: If removing a category or interlanguage link at the start of a mixed line (including when preceded only by HTML comments) would expose MediaWiki line-start block syntax (such as `*`, `#`, `;`, `:`, `=`, `----`, `{|`) or any non-plain-text syntax (such as templates, parser functions, links, or tags), or if moving it could form a heading or join inline syntax (such as `==Text==[[Category:A]]`), the affected links are left in place to preserve rendering semantics; space-indented blank lines are also preserved.
5. **Relative order and unclosed-tail protection**: When a category or interlanguage link stays in place in a protected position, earlier matching links of the same kind also stay in place to preserve relative order. Pages ending inside an unclosed comment or table are skipped in full.

## Examples

### Default Mode

Before:

```wikitext
[[Category:A]]
Body content
[[Category:B]]
```

After:

```wikitext
Body content

[[Category:A]]
[[Category:B]]
```

### Inline Categories and Interlanguage Links

```ts
import { tidy } from 'wikitidy';

const result = tidy('[[en:Foo]]\nBody content\n[[Category:A]]\n[[ja:Bar]]\n[[Category:B]]', {
    rules: {
        'style/trailing-categories': [
            'on',
            {
                categoryStyle: 'inline',
                langlinkPrefixes: ['en', 'ja'],
            },
        ],
    },
});
// result.code === 'Body content\n\n[[Category:A]][[Category:B]]\n\n[[en:Foo]]\n[[ja:Bar]]'
```

## Options

```ts
export type CategoryStyle = 'multiline' | 'inline';

export interface TrailingCategoriesOptions {
    /** Layout for trailing categories: `'multiline'` puts one per line (default), `'inline'` places them consecutively on one line; interlanguage links are always one per line. */
    readonly categoryStyle?: CategoryStyle;
    /** Interlanguage link prefixes to move to the very end (case-insensitive, e.g. `['en', 'ja']`). Defaults to an empty array. */
    readonly langlinkPrefixes?: readonly string[];
    /** Number of blank lines (`0` or `1`) kept between body text and categories, and between categories and interlanguage links. Defaults to `1`. */
    readonly blankLines?: BlankLineCount;
}
```
