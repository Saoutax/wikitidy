---
ruleId: style/redirect-syntax
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/redirect-syntax`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Normalizes localized, non-uppercase, optional-colon, or non-standard-whitespace MediaWiki redirect prefixes (such as `#重定向 [[目标]]`, `#重新導向:[[目標]]`, `#redirect  [[Target]]`, and `＃リダイレクト\n[[目標]]`) to the standard `#REDIRECT ` prefix (uppercase, no colon, and a single space before the target link).

## Motivation & Safety

MediaWiki allows localized redirect keywords, case variants, an optional half-width colon, and arbitrary whitespace separators on multilingual wikis. Standardizing them to `#REDIRECT ` improves source consistency and readability in multilingual and collaborative workflows:

1. **Standardized prefix**:
    - Converts localized redirect keywords and full-width variants to uppercase English `#REDIRECT` (for example, `#重定向 [[目标]]` → `#REDIRECT [[目标]]`, `#重新導向 [[目標]]` → `#REDIRECT [[目標]]`, and `＃リダイレクト [[目標]]` → `#REDIRECT [[目標]]`);
    - Converts English case variants to uppercase (for example, `#redirect [[Target]]` and `#Redirect [[Target]]` → `#REDIRECT [[Target]]`);
    - Removes the optional half-width colon `:` after the redirect keyword and normalizes whitespace between the keyword and `[[` to a single ASCII space (for example, `#重定向:[[目标]]`, `#REDIRECT[[Target]]`, and `#REDIRECT\n[[Target]]` → `#REDIRECT [[目标]]`).
2. **Respects the current site configuration**: Rewrites only redirects recognized as valid under the current site configuration. If a custom site does not enable the English `#redirect` magic word, the rule conservatively skips rewriting to avoid breaking redirects.
3. **Minimal scope**: Modifies only the prefix between the redirect keyword and the target link `[[`, preserving any leading whitespace/blank lines before the redirect marker as well as the target link and any following categories, behavior switches, or other content. To also remove ineffective display text from redirect links, pair this rule with [`lint/redirect-link-text`](../lint/redirect-link-text.md).
4. **Protected and non-redirect contexts**: Does not modify redirect-like text on non-initial body lines, inside `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, HTML comments, `<includeonly>`, or template parameters, nor invalid forms using a full-width colon or an invalid target.
5. **Disabled by default**: Different wiki communities may have established conventions such as `#重定向`, `#転送`, or `#Redirect`. This rule is disabled by default under zero configuration and must be explicitly enabled in `rules`. It has no additional options.

## Examples

### Normalized Prefixes

Before:

```wikitext
#重定向 [[目标页面]]
```

After:

```wikitext
#REDIRECT [[目标页面]]
```

Prefixes with an optional colon, mixed casing, or non-standard whitespace:

```wikitext
#重新導向:[[目標頁面]]
#redirect  [[Target]]
＃リダイレクト
[[目標ページ]]
```

Are respectively normalized to:

```wikitext
#REDIRECT [[目標頁面]]
#REDIRECT [[Target]]
#REDIRECT [[目標ページ]]
```

### Edge Cases Not Modified

```wikitext
#REDIRECT [[Target page]]
#重定向：[[目标页面]]
Body paragraph
#重定向 [[目标页面]]
<nowiki>#重定向 [[目标页面]]</nowiki>
<!-- #重定向 [[目标页面]] -->
```

### Enabling the Rule

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('#重定向:[[目标页面]]', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/redirect-syntax': 'on',
    },
});
// result.code === '#REDIRECT [[目标页面]]'
```
