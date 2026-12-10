---
ruleId: lint/useless-fragment
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/useless-fragment`

## Rule Details

Removes ineffective `#fragment` anchors from non-page link targets such as categories and files (for example, fixing `[[Category:Foo#bar]]` to `[[Category:Foo]]`).

## Motivation & Safety

MediaWiki completely ignores `#fragment` anchors when parsing category links and file embeds, so removing them does not change rendering or categorization semantics. `#fragment` anchors on regular internal links are meaningful and are left untouched by this rule.

> [!NOTE]
> This rule only runs when processing wikitext strings via `tidy()` (or `tidier.tidy()`). Calling `tidyAst()` skips this rule and emits a warning in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category
tidy('[[Category:Foo#bar]]', {
    categories: { lint: 'on' },
});

// Option 2: Enable this rule individually
tidy('[[Category:Foo#bar]]', {
    rules: { 'lint/useless-fragment': 'on' },
});
```

## Examples

### Triggered Fixes

Before:

```wikitext
[[Category:Foo#bar]]
[[File:Example.png#bar]]
```

After:

```wikitext
[[Category:Foo]]
[[File:Example.png]]
```

### Edge Cases Not Triggered

```wikitext
[[Foo#bar]]
[[#bar]]
<nowiki>[[Category:Foo#bar]]</nowiki>
```
