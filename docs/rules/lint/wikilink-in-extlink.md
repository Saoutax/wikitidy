---
ruleId: lint/wikilink-in-extlink
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: false
---

# `lint/wikilink-in-extlink`

## Rule Details

Fixes syntax errors where an internal link (`[[...]]`) or a linked file embed (`[[File:...]]`) is nested inside the display text of an external link (corresponding to MediaWiki Linter's `wikilink-in-extlink`).

- Unwraps internal links inside external links into plain display text (for example, `[https://example.com [[Foo|bar]]]` -> `[https://example.com bar]`);
- Adds or rewrites an empty `link=` parameter on file embeds inside external links that do not already disable linking (for example, `[https://example.com [[File:Example.png]]]` -> `[https://example.com [[File:Example.png|link=]]]`).

## Motivation & Safety

HTML does not allow nested `<a>` tags. When an internal link or a clickable image appears inside the display text of an external link, browsers forcibly split the markup, causing the external link to be truncated or the internal link to break.

Because unwrapping an internal link removes its original navigation target and adding `|link=` disables clicking through to the file description page, both changes alter link interaction behavior. This rule is therefore marked **`unsafe`** and disabled by default (it is not enabled automatically even when both the `lint` category and `allowUnsafe: true` are enabled; it must be enabled explicitly in `rules`).

Non-`[[...]]` constructs nested inside external links, such as `<ref>`, are left unchanged.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

tidy('[https://example.com [[Foo|bar]]]', {
    rules: { 'lint/wikilink-in-extlink': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
[https://example.com [[Foo]]]
[https://example.com [[Foo|bar]]]
[https://example.com [[File:Example.png]]]
[https://example.com [[File:Example.png|link=Bar]]]
```

After:

```wikitext
[https://example.com Foo]
[https://example.com bar]
[https://example.com [[File:Example.png|link=]]]
[https://example.com [[File:Example.png|link=]]]
```

### Edge Cases Not Triggered

```wikitext
[https://example.com Example text]
[https://example.com [[File:Example.png|link=]]]
[https://example.com <ref>[[Foo]]</ref>]
<nowiki>[https://example.com [[Foo]]]</nowiki>
```
