---
ruleId: style/extlink-space
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/extlink-space`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Normalizes whitespace between the URL and display text in external links (`[url text]`) to a single ASCII space, and removes redundant trailing whitespace in external links without display text.

## Motivation & Safety

In MediaWiki, only a single space is needed between an external link's URL and its display text. Extra spaces or tabs are typically collapsed during rendering, so cleaning them keeps wikitext tidy without altering the link target or rendered output:

1. **External links with display text**: Normalizes `[https://example.com   Example]` or `[https://example.com\tExample]` to `[https://example.com Example]`, while preserving nested templates, comments, and other nodes inside the display text.
2. **External links without display text**: Removes trailing whitespace from `[https://example.com   ]`, simplifying it to `[https://example.com]`, while preserving labels that would otherwise become empty and alter automatic numbering (such as a tab-only label).
3. **Protected contexts**: Automatically skips `<nowiki>`, `<pre>` (including `<pre format="wikitext">`), `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.

## Examples

Before:

```wikitext
See [https://example.com   here] and [https://example.org  ].
```

After:

```wikitext
See [https://example.com here] and [https://example.org].
```
