---
ruleId: style/trailing-whitespace
category: style
safety: safe
zeroConfigEnabled: true
defaultEnabled: true
supportsTidyAst: true
---

# `style/trailing-whitespace`

## Rule Details

Removes ASCII spaces (` `) and tabs (`\t`) at the end of lines, on whitespace-only lines, and at the end of the document when they do not affect rendering.

## Motivation & Safety

Trailing spaces and tabs are usually invisible, clutter source diffs, and are ignored in normal MediaWiki rendering. To avoid changing rendering semantics or corrupting protected syntax, this rule strictly observes the following boundaries:

1. **ASCII horizontal whitespace only**: Removes only spaces (` `) and tabs (`\t`), preserving Unicode whitespace characters such as `\u00A0` (non-breaking space) and `\u3000` (ideographic full-width space) that are not collapsed by MediaWiki or HTML.
2. **Protects indented `<pre>` lines**: Lines starting with an ASCII space (including space-only lines) are skipped with their trailing whitespace intact—once an indented `<pre>` block is open, a space-only line continues the preformatted block, whereas stripping its leading spaces would split it into two `<pre>` blocks. Tab-only blank lines do not trigger `<pre>` and are cleared along with trailing whitespace.
3. **Protected contexts and inner syntax**: Automatically skips `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, and other extension tags, HTML comments, template calls, parser functions, parameters, and tag attributes, trimming only plain wikitext and outer structural line endings (such as headings, lists, and table cells).

## Examples

### Standard Cleanup

```ts
import { tidy } from 'wikitidy';

const input = '== Heading ==  \nFirst paragraph\t \n\t\n* List item  ';
const result = tidy(input);
// result.code === '== Heading ==\nFirst paragraph\n\n* List item'
```

Spaces and tabs within a line are preserved, including long runs used for alignment. In `'Left     right\t  '`, only the whitespace after `right` is removed.

### Edge Cases Not Modified

```ts
import { tidy } from 'wikitidy';

// Indented preformatted lines, Unicode whitespace, and protected contexts remain untouched
tidy(' Indented preformatted line  \n'); // ' Indented preformatted line  \n'
tidy('Text\u00A0\nText\u3000\n'); // 'Text\u00A0\nText\u3000\n'
tidy('<nowiki>Keep trailing spaces  </nowiki>'); // '<nowiki>Keep trailing spaces  </nowiki>'
tidy('<!-- Trailing spaces in comment  -->'); // '<!-- Trailing spaces in comment  -->'
tidy('{{Template|param value  \n}}'); // '{{Template|param value  \n}}'
```
