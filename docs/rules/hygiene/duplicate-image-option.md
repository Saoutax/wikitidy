---
ruleId: hygiene/duplicate-image-option
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/duplicate-image-option`

## Rule Details

Removes duplicate, semantically equivalent built-in image options in file embeds (`[[File:...]]`), galleries (`<gallery>`), and image maps (`<imagemap>`), keeping the first occurrence and removing subsequent duplicates.

## Motivation & Safety

In MediaWiki file embeds, gallery items, and image maps, repeating the same built-in option multiple times (such as `|thumb|thumb`, `|right|right`, `|200px|200px`, or localized aliases of the same option such as `|thumbnail|thumb`) does not change the rendered output, but adds maintenance noise and triggers duplicate-image-option lint warnings.

Using the `Parser.config` provided by the caller to `wikiparser-node`, this rule dynamically recognizes all built-in image options and their localized aliases (for example, `thumbnail` and `thumb`, `200px` and `200像素`, `upright=1.5` and `upright 1.5`). Without changing rendering semantics, for non-conflicting and strictly equivalent duplicates it **keeps the first occurrence (preserving its original spelling and outer whitespace) and removes subsequent duplicates**.

The following cases are **automatically skipped**:

1. **Captions and unknown/invalid options**: Skips regular captions (even when multiple captions have identical text) as well as unrecognized options or options unsupported in the current context (for example, `thumb` or `200px` inside `<gallery>`).
2. **Same option with conflicting values**: When the same option appears with multiple different values, the entire group is skipped rather than arbitrarily choosing one (such as `|100px|200px`, `|200px|100px|200px`, `|alt=a|alt=b`, `|link=A|link=B`, `|upright|upright=0.75`).
3. **Mutually exclusive option group conflicts**: When multiple distinct options appear within the framing group (`thumb`/`thumbnail`, `thumb=...`, `frame`/`framed`, `frameless`), horizontal alignment group (`left`, `right`, `center`, `none`), or vertical alignment group (`baseline`, `sub`, `super`, `top`, `text-top`, `middle`, `bottom`, `text-bottom`)—such as `|left|right|left` or `|thumb|frame|thumb`—that entire mutually exclusive group is skipped.
4. **Strict equivalence check for valued options**: Options with values are deduplicated only when every duplicate is plain text and matches literally after trimming leading and trailing whitespace (identical empty values such as `link=` or `alt=` may also be deduplicated). Valued options containing templates, magic words, template parameters, HTML comments, transclusion control tags (`<noinclude>` / `<includeonly>` / `<onlyinclude>`), or other inline syntax/tags are skipped, as are malformed widths with trailing extra `px` (such as `200pxpx`).
5. **Dynamic sibling options between duplicates**: If a parameter containing templates, magic words, template parameters, or transclusion control tags appears between the first and last occurrence of a duplicate option (such as `[[File:Example.png|200px|{{{size|}}}|200px]]`), deduplication of that option is conservatively skipped in case the intervening dynamic content expands to an overriding option and changes precedence. Dynamic content outside the duplicate span (such as a template in a trailing caption) is unaffected.
6. **Protected contexts**: Automatically skips content inside `<nowiki>`, `<pre>` (including `<pre format="wikitext">`), `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.

## Usage

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the hygiene category
tidy('[[File:Example.png|thumb|thumb|Caption]]', {
    categories: { hygiene: 'on' },
});

// Option 2: Enable this rule individually
tidy('[[File:Example.png|thumb|thumb|Caption]]', {
    rules: { 'hygiene/duplicate-image-option': 'on' },
});
```

> [!NOTE]
> Built-in image options and their localized aliases are read from the `Parser.config` configured by the caller on `wikiparser-node` (when calling `tidyAst()`, the configuration bound to the parsed document is respected). To support site-specific localized option aliases, configure `Parser.config` properly before parsing.

## Examples

### Deduplicated

Before:

```wikitext
[[File:Example.png|thumb|thumb]]
[[File:Example.png|right|right|Caption]]
[[File:Example.png|200px|200px]]
[[File:Example.png|frameless|border|frameless]]
[[File:Example.png|thumbnail|thumb|200px|200像素]]

<gallery>
File:Example.png|alt=Example|alt=Example|Caption
</gallery>

<imagemap>
File:Example.png|thumb|200px|thumb|200px|Caption
default [[Main Page]]
</imagemap>
```

After:

```wikitext
[[File:Example.png|thumb]]
[[File:Example.png|right|Caption]]
[[File:Example.png|200px]]
[[File:Example.png|frameless|border]]
[[File:Example.png|thumbnail|200px]]

<gallery>
File:Example.png|alt=Example|Caption
</gallery>

<imagemap>
File:Example.png|thumb|200px|Caption
default [[Main Page]]
</imagemap>
```

### Unchanged edge cases

```wikitext
[[File:Example.png|left|right]]
[[File:Example.png|left|right|left]]
[[File:Example.png|100px|200px]]
[[File:Example.png|200px|100px|200px]]
[[File:Example.png|thumb|frame]]
[[File:Example.png|alt=a|alt=b]]
[[File:Example.png|link=A|link=B]]
[[File:Example.png|upright|upright=0.75]]
[[File:Example.png|Caption 1|Caption 2]]
[[File:Example.png|alt={{T}}|alt={{T}}]]
[[File:Example.png|200px|{{{size|}}}|200px]]
<nowiki>[[File:Example.png|thumb|thumb]]</nowiki>
```
