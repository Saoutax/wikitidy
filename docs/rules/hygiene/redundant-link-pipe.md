---
ruleId: hygiene/redundant-link-pipe
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/redundant-link-pipe`

## Rule Details

Removes redundant internal link pipes when the display text is equivalent to the link target without changing the rendered output, simplifying `[[target|target]]` to `[[target]]`.

## Motivation & Safety

Removing redundant pipes reduces wikitext noise. This rule validates and compares the link target and display text against the active site configuration; when both resolve to the same page title, it replaces the target with the display text and removes the pipe (for example, `[[ Foo |Foo]]` -> `[[Foo]]`, `[[a_b|a b]]` -> `[[a b]]`, `[[foo|Foo]]` -> `[[Foo]]`), yielding the shortest form while keeping the rendered text completely unchanged. The following cases are **automatically skipped**:

1. **Display-sensitive characters**: Targets or labels containing `#` (anchors), `%` (percent-encoding), or `|`.
2. **Leading or trailing whitespace in display text**: For example, `[[Foo| Foo ]]`, to avoid losing whitespace in the displayed label.
3. **Leading colon or invalid title**: Targets starting with `:` (for example, `[[:Category:Example|Category:Example]]`) or invalid titles.
4. **Complex syntax**: Targets or display text containing non-plain-text syntax such as templates, comments, or tags.
5. **Special namespace links**: Only regular internal links are processed; links in special namespaces such as categories and files are automatically skipped (using the site configuration to recognize namespace aliases).
6. **Protected contexts**: Automatically skips content inside `<nowiki>`, `<pre>` (including `<pre format="wikitext">`), `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.

## Usage

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the hygiene category
tidy('[[Example Page|Example Page]]', {
    categories: { hygiene: 'on' },
});

// Option 2: Enable this rule individually
tidy('[[Example Page|Example Page]]', {
    rules: { 'hygiene/redundant-link-pipe': 'on' },
});
```

> [!NOTE]
> Whether initial-letter case differences are treated as equivalent is determined by `Parser.config.capitalLinks` in `wikiparser-node` (defaults to `true`; when set to `false` for case-sensitive wikis such as Wiktionary, the rule automatically skips `[[foo|Foo]]`).

## Examples

### Simplified

Before:

```wikitext
See [[Help Page|Help Page]], [[Foo_Bar|Foo Bar]], and [[mediaWiki|MediaWiki]].
```

After:

```wikitext
See [[Help Page]], [[Foo Bar]], and [[MediaWiki]].
```

### Unchanged edge cases

```wikitext
[[#Section|#Section]]
[[Foo#Section|Foo]]
[[Foo%20Bar|Foo%20Bar]]
[[Foo| Foo ]]
[[:Category:Example|Category:Example]]
[[Example|Different display text]]
<nowiki>[[Example|Example]]</nowiki>
```
