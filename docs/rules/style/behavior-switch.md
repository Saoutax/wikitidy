---
ruleId: style/behavior-switch
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/behavior-switch`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Normalizes MediaWiki behavior switches (such as `__notoc__`, `__NOCC__`, `__无目录__`, and `＿＿目次＿＿`) to standard half-width double underscores and uppercase English names (such as `__NOTOC__`, `__NOCONTENTCONVERT__`, and `__TOC__`).

## Motivation & Safety

Behavior switches in MediaWiki have case variants, English shorthands, localized aliases across languages, and full-width underscore forms. Standardizing them to uppercase English improves readability and consistency in multilingual and collaborative editing:

1. **Standard uppercase English**:
    - Converts case-insensitive switches to uppercase (for example, `__notoc__` and `__NoToc__` → `__NOTOC__`);
    - Expands English shorthands to their canonical full English names (for example, `__NOCC__` → `__NOCONTENTCONVERT__` and `__NOTC__` → `__NOTITLECONVERT__`);
    - Converts localized aliases and full-width underscore variants to standard half-width English forms (for example, `__无目录__` → `__NOTOC__`, `＿＿目次＿＿` → `__TOC__`, `__隐藏分类__` → `__HIDDENCAT__`, `__消除歧义__` → `__DISAMBIG__`, and `__静态重定向__` → `__STATICREDIRECT__`).
2. **Respects the current site configuration**: Maps behavior switches according to the enabled switch list and case-sensitivity rules of the active site configuration, rewriting only valid behavior switches recognized by the current site. For purely localized switches on custom sites that have no English alias, full-width underscores are converted to half-width if an equivalent half-width form exists; otherwise they are left untouched.
3. **Boundary collision protection**: When a full-width underscore switch immediately follows text containing `__` on the left and converting it to half-width would cause the preceding text to be eagerly parsed as a different behavior switch (such as `__notoc＿＿目次＿＿`), the rule conservatively skips it to avoid changing parse semantics.
4. **Protected and literal-sensitive contexts**: Automatically skips `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, HTML comments, `<includeonly>`, and content inside template calls, parser functions, template parameters, category sort keys, and manual language conversion rules.
5. **Disabled by default**: Different wiki communities may have established conventions favoring localized forms or English shorthands. This rule is disabled by default under zero configuration and must be explicitly enabled in `rules`. It has no additional options.

## Examples

Before:

```wikitext
__notoc__
__nocc__
__无目录__
＿＿目次＿＿
__消除歧义__
#REDIRECT [[Target page]] __静态重定向__
```

After:

```wikitext
__NOTOC__
__NOCONTENTCONVERT__
__NOTOC__
__TOC__
__DISAMBIG__
#REDIRECT [[Target page]] __STATICREDIRECT__
```

### Enabling the Rule

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('__无目录__\n__nocc__\n＿＿目次＿＿', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/behavior-switch': 'on',
    },
});
// result.code === '__NOTOC__\n__NOCONTENTCONVERT__\n__TOC__'
```
