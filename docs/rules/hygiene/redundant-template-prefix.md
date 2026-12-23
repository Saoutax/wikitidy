---
ruleId: hygiene/redundant-template-prefix
category: hygiene
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: true
---

# `hygiene/redundant-template-prefix`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Removes redundant template namespace prefixes from template transclusions (for example, simplifying `{{Template:Example}}` to `{{Example}}`), dynamically recognizing all template namespace aliases from the active site configuration.

## Motivation & Safety

In MediaWiki, `{{...}}` defaults to the Template namespace, so explicitly writing `Template:` or a localized alias is usually unnecessary. Using the site's template namespace aliases (including case variants, underscore/space variants, multilingual aliases, and custom site aliases), this rule minimally strips the redundant prefix, its colon, and any horizontal whitespace immediately following the colon, while preserving the original template name's casing, underscores, outer whitespace, line breaks, and HTML comments.

For template transclusions with transclusion modifiers (such as `subst:`, `safesubst:`, `msg:`, `raw:`, and their localized aliases) or a redundant leading colon (such as `{{:Template:Example}}`), this rule similarly strips the redundant template namespace prefix while preserving the modifier itself.

The following cases are **automatically skipped**:

1. **Normal transclusions and other namespaces**: Transclusions that already omit the template prefix (such as `{{Example}}`), main-namespace transclusions (such as `{{:Example}}`), transclusions from other namespaces (such as `{{User:Example}}`, `{{Template talk:Example}}`), and parser functions or magic words (such as `{{#if:...}}`, `{{msgnw:Template:Example}}`, `{{int:Template:Example}}`).
2. **Double prefixes and namespace collisions**: Cases where stripping the prefix would change the target namespace or page (such as `{{Template:Template:Example}}`, `{{Template:User:Example}}`, `{{Template:Talk:Example}}`).
3. **Main-namespace and subpage path collisions**: Cases where the name after stripping would start with `:`, `/`, or `../` (such as `{{Template:/sub}}`, `{{Template:&#47;sub}}`).
4. **Magic word, parser function, and modifier collisions**: Cases where stripping the prefix would invoke a transclusion modifier, parser function, or magic word variable (such as `{{Template:PAGENAME}}`, `{{subst:Template:PAGENAME}}`, `{{Template:!}}`, `{{Template:lc:abc}}`, `{{msg:Template:lc:abc}}`, `{{Template:subst:Foo}}`). Transclusions that already have a `msg:` / `raw:` modifier and only collide with a colon-less magic word variable (such as `{{msg:Template:PAGENAME}}`) can still be safely simplified to `{{msg:PAGENAME}}`.
5. **Dynamic template names and transclusion control tags**: Template names containing nested templates, template parameters, or `<noinclude>` / `<includeonly>` / `<onlyinclude>` tags (such as `{{Template:{{name}}}}`, `{{Template:{{{1}}}}}`).
6. **Comment interrupting the prefix**: Cases where an HTML comment separates the prefix from the colon (such as `{{Template<!-- comment -->:Example}}`).
7. **Protected contexts**: Automatically skips content inside `<nowiki>`, `<pre>` (including `<pre format="wikitext">`), `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.

## Usage

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

// Option 1: Enable the hygiene category
tidy('{{Template:Example|a=1}}', {
    parserConfig: Parser.getConfig(),
    categories: { hygiene: 'on' },
});

// Option 2: Enable this rule individually
tidy('{{Template:Example|a=1}}', {
    parserConfig: Parser.getConfig(),
    rules: { 'hygiene/redundant-template-prefix': 'on' },
});
```

> [!NOTE]
> Template namespace aliases as well as magic word and parser function collision checks are read from [`parserConfig`](../../configuration.md#site-configuration-parserconfig). When using `tidyAst()`, pass the same configuration used to parse the document.

## Examples

### Simplified

Before:

```wikitext
{{Template:Example}}
{{template:foo_bar|a=1}}
{{模板:示例}}
{{ Template : Infobox }}
{{subst:Template:Example}}
{{:Template:Example}}
{{Template:Outer|a={{模板:Inner}}}}
```

After:

```wikitext
{{Example}}
{{foo_bar|a=1}}
{{示例}}
{{ Infobox }}
{{subst:Example}}
{{Example}}
{{Outer|a={{Inner}}}}
```

### Unchanged edge cases

```wikitext
{{Example}}
{{:Example}}
{{User:Example}}
{{Template:Template:Example}}
{{Template:User:Example}}
{{Template:/sub}}
{{Template:PAGENAME}}
{{Template:lc:abc}}
{{Template:subst:Foo}}
{{Template:{{name}}}}
{{Template<!-- comment -->:Example}}
<nowiki>{{Template:Example}}</nowiki>
```
