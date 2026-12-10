---
ruleId: lint/misplaced-self-closing-tag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `lint/misplaced-self-closing-tag`

## Rule Details

Heuristically fixes mistyped inline formatting closing tags written as self-closing tags on the same line (for example, turning `<small>text<small/>` into `<small>text</small>`).

## Motivation & Safety

When writing wikitext by hand, it is common to mistype a closing tag `</small>` as `<small/>`. Under MediaWiki (RemexHtml) parsing semantics, `<small>text<small/>following content` treats `<small/>` as a second opening tag, keeping the following content inside `<small>` formatting. Rewriting it to `</small>` materially changes how subsequent content renders, so this rule is marked as `unsafe` and disabled by default (it will not be enabled automatically even when both the `lint` category and `allowUnsafe` are enabled; it must be enabled explicitly under `rules`).

To minimize false positives, this rule only triggers when all of the following conditions are met:

- Targets only attribute-free (including whitespace-only, such as `<small/>` and `<small />`) common paired inline formatting tags (such as `small`, `big`, `b`, `strong`, `i`, `em`, `u`, `s`, `del`, `ins`, `code`, `sub`, and `sup`), automatically excluding valid void elements like `br`, `hr`, and `wbr`, as well as container tags that may be used as empty placeholders such as `div`, `span`, `p`, `td`, and `tr`;
- Within the same syntactic level (never crossing template, tag, or other container boundaries) and **without crossing a line break**, there is exactly one preceding unclosed opening tag of the same name;
- No valid closing tag `</tag>` of the same name appears later on the same line after the self-closing tag;
- Automatically skips extension tags such as `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, and `<math>`, HTML comments, and transclusion control tags such as `<includeonly>`, `<noinclude>`, and `<onlyinclude>`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

tidy('The Daily News<br/><small>Issue No. 164 (News Report)<small/>', {
    rules: { 'lint/misplaced-self-closing-tag': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
The Daily News<br/><small>Issue No. 164 (News Report)<small/>
```

After:

```wikitext
The Daily News<br/><small>Issue No. 164 (News Report)</small>
```

### Edge Cases (Not Triggered)

```wikitext
<small/>
<div>text<div/>
<small>text<small class="note"/>
<small>first line
second line<small/>
<small><small>nested<small/>
<small>first part<small/>second part</small>
<nowiki><small>text<small/></nowiki>
```
