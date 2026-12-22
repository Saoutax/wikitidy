---
ruleId: hygiene/duplicate-category
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/duplicate-category`

## Rule Details

Removes duplicate top-level categories on a page and cleans up extra blank lines and adjacent whitespace left behind by the removed category lines.

## Motivation & Safety

1. **Sort key protection**:
    - When none of the duplicates have a sort key (or all have empty sort keys), or all share the same sort key, the earliest occurrence is kept and subsequent duplicates are removed.
    - When an occurrence with no or an empty sort key appears before a unique non-empty sort key, the earlier unkeyed occurrence is removed and the earliest occurrence with that sort key is kept.
    - When a non-empty sort key appears before an occurrence with no or an empty sort key, or when multiple distinct non-empty sort keys exist, the entire category group is skipped.
    - A space sort key (such as `[[Category:Example| ]]`) is treated as a valid non-empty sort key.
2. **Top-level categories only**: Skips categories inside templates, tables, `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, HTML comments, and leading-space preformatted lines.
3. **Template pages skipped entirely**: Pages containing `<noinclude>`, `<includeonly>`, or `<onlyinclude>` are skipped in full.
4. **Complex syntax skipped**: Categories whose name or sort key contains non-plain-text syntax (such as templates, parameters, or comments) or a `#fragment` anchor are excluded from deduplication.
5. **Whitespace and syntax protection**: Only cleans up blank lines or redundant adjacent spaces directly caused by removing a category, leaving existing blank lines (including space-indented blank lines) untouched. If removing a category at the logical start of a line (including lines preceded only by HTML comments) would expose MediaWiki line-start block syntax (such as `*`, `#`, `;`, `:`, `=`, `----`, `{|`) or any non-plain-text syntax (such as templates, parser functions, links, or tags), or if removing a duplicate could form a heading or join inline syntax (such as `==Text==[[Category:A]]`), the affected category is left intact.

## Usage

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the hygiene category
tidy('[[Category:Example]]\n[[Category:Example]]', {
    categories: { hygiene: 'on' },
});

// Option 2: Enable this rule individually
tidy('[[Category:Example]]\n[[Category:Example]]', {
    rules: { 'hygiene/duplicate-category': 'on' },
});
```

## Examples

### Deduplicated

Before:

```wikitext
Body text 1

[[Category:Example]]

Body text 2

[[Category:Example|Sort]]
[[Category:Other]]
[[Category:Other]]
```

After:

```wikitext
Body text 1

Body text 2

[[Category:Example|Sort]]
[[Category:Other]]
```

### Unchanged edge cases

```wikitext
[[Category:Example|A]]
[[Category:Example]]

[[Category:Example|A]]
[[Category:Example|B]]

[[Category:{{PAGENAME}}]]
[[Category:{{PAGENAME}}]]

<noinclude>[[Category:Templates]]</noinclude>
[[Category:Templates]]
```
