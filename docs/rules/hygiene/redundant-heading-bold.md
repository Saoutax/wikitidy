---
ruleId: hygiene/redundant-heading-bold
category: hygiene
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `hygiene/redundant-heading-bold`

## Rule Details

Removes balanced, redundant bold markup (`'''`, `'''''`, and attribute-less `<b>` / `<strong>`) inside level 1–6 MediaWiki section headings (`=` through `======`), preserving italics for bold-italic markup.

## Motivation & Safety

In most MediaWiki skins, section headings already convey hierarchical emphasis, making extra `'''`, `<b>`, or `<strong>` markup redundant. However, some skins (for example, level-2 headings in Vector 2022) do not render headings in bold by default, and removing bold markup may affect table-of-contents styling, HTML semantics, or selective emphasis within a heading. For this reason, this rule is marked `unsafe` and disabled by default (even when both the `hygiene` category and `allowUnsafe` are enabled, it is not turned on automatically and must be explicitly enabled in `rules`).

This rule handles both whole-heading and partial bold formatting inside headings (including display text of embedded internal/external links and visible inline LanguageConverter output), and downgrades balanced `'''''` to `''` to preserve italics. If removing bold markup leaves a heading's leading or trailing character immediately adjacent to `=` (such as `=='''=Heading='''==`), a single space is automatically inserted on the adjacent side to prevent altering the heading level.

The following cases are **automatically skipped**:

1. **Non-wikitext headings**: Bold markup in body text and inside HTML `<h1>`–`<h6>` tags.
2. **Attributed bold tags and CSS styling**: `<b>`/`<strong>` tags with any attributes (such as `<b id="anchor">`, `<strong class="lead">`) and inline styles such as `<span style="font-weight:bold">`.
3. **Unclosed, lone, or cross-boundary markup**: Unpaired `'''`, `<b>`, or `<strong>`, as well as bold markup paired across `<noinclude>` / `<includeonly>` / `<onlyinclude>` boundaries.
4. **Cases that could break syntax or empty content**: Removals or downgrades that would merge adjacent apostrophes, accidentally form new syntax (such as `[[`, `{{`, `-{`, `://`, etc.), or leave a heading, link display text, or conversion target blank.
5. **Non-direct-display and protected contexts**: Inside extension tags such as `<ref>`, `<nowiki>`, `<pre>` (including `<pre format="wikitext">`), `<syntaxhighlight>`, `<poem>`, and `<math>`; HTML comments; template/magic-word arguments; LanguageConverter blocks with hidden, global-rule, or non-inline-output flags (such as `H`, `A`, `T`, `-`, `D`, `N`); and the source side of one-way conversion rules.

## Usage

```ts
import { tidy } from 'wikitidy';

tidy("== '''Introduction''' ==", {
    rules: { 'hygiene/redundant-heading-bold': 'on' },
});
```

## Examples

### Cleaned

Before:

```wikitext
== '''Introduction''' ==
=== '''''Background''''' and <b>Overview</b> ===
==== [[Example Page|<strong>Example Page</strong>]] ====
== -{zh-cn:'''甲'''; zh-tw:'''乙'''}- ==
=='''=Heading with equals='''==
```

After:

```wikitext
== Introduction ==
=== ''Background'' and Overview ===
==== [[Example Page|Example Page]] ====
== -{zh-cn:甲; zh-tw:乙}- ==
== =Heading with equals= ==
```

> [!TIP]
> When enabled together with `hygiene/redundant-link-pipe`, `==== [[Example Page|<strong>Example Page</strong>]] ====` is further simplified to `==== [[Example Page]] ====` in a single pass.

### Unchanged edge cases

```wikitext
== ''Italic only'' ==
<h2><b>HTML heading</b></h2>
== <b id="anchor">Attributed bold</b> ==
== <span style="font-weight:bold">CSS bold</span> ==
== '''Unclosed bold ==
== '''''' ==
== a'<b>'b</b> ==
== Heading<ref>'''Footnote bold'''</ref> ==
== {{lang|en|'''Text'''}} ==
== -{H|zh-cn:'''甲'''}- ==
== <nowiki>'''Literal text'''</nowiki> ==
```
