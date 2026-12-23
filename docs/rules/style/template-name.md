---
ruleId: style/template-name
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/template-name`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Formats the name of regular template transclusions, supporting first-letter casing, space/underscore unification, collapsing consecutive separators, trimming outer horizontal whitespace, and include/exclude filtering.

## Motivation & Safety

- **Scope**: Applies only to regular templates (`{{...}}`), skipping parser functions, magic words, and `{{#invoke:...}}`. Preserves transclusion modifiers (such as `subst:`), explicit namespace prefixes (such as `Template:`, `:`, and `User:`), and `#fragment` untouched, formatting only the main page title (to remove redundant `Template:` prefixes, pair with `hygiene/redundant-template-prefix`).
- **Case sensitivity constraints**: First-letter casing applies only to ASCII letters (`A`–`Z` / `a`–`z`), leaving non-ASCII characters unchanged. If the current site configuration is case-sensitive on the first letter, case rewriting is automatically skipped.
- **Whitespace trimming**: `trim` removes only redundant horizontal whitespace and leading/trailing underscores in the main title while preserving newlines and indentation around the name.
- **Skipped cases**: Dynamic template names (the outer template is skipped, while inner static templates can still be formatted), names interspersed with HTML comments, forms whose rewriting would trigger magic words/modifiers or path conflicts, and content inside `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.

## Examples

### Default Configuration

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy(wikitext, {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/template-name': 'on',
    },
});
```

Before:

```wikitext
{{ _cite__web_ |title=Example}}
{{Template:infobox_person
  |name = Alice
}}
{{subst:foo_bar}}
{{über_alles}}
```

After:

```wikitext
{{Cite web|title=Example}}
{{Template:Infobox person
  |name = Alice
}}
{{subst:Foo bar}}
{{über alles}}
```

### Custom Options and Include/Exclude Lists

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('{{cite_web|title=A}} {{infobox_person|name=B}}', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/template-name': [
            'on',
            {
                exclude: ['cite web'],
                separator: 'underscore',
            },
        ],
    },
});
// result.code === '{{cite_web|title=A}} {{Infobox_person|name=B}}'
```

## Options

```ts
export type TemplateNameFirstLetter = 'upper' | 'lower' | 'preserve';

export type TemplateNameSeparator = 'space' | 'underscore' | 'preserve';

export type TemplateMatcher = string | RegExp;

export interface TemplateNameOptions {
    /** First-letter casing style. Defaults to `'upper'` (applies to ASCII letters only). */
    readonly firstLetter?: TemplateNameFirstLetter;
    /** Space vs. underscore style. Defaults to `'space'`. */
    readonly separator?: TemplateNameSeparator;
    /** Whether to collapse consecutive spaces/underscores inside the name into a single separator. Defaults to `true`. */
    readonly collapseSpaces?: boolean;
    /** Whether to trim outer horizontal whitespace and redundant leading/trailing underscores in the title body (preserving newlines and indentation). Defaults to `true`. */
    readonly trim?: boolean;
    /** Template allowlist; unrestricted when omitted. */
    readonly include?: readonly TemplateMatcher[];
    /** Template denylist; takes precedence over `include`. */
    readonly exclude?: readonly TemplateMatcher[];
}
```
