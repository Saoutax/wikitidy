---
ruleId: style/void-tag-style
category: style
safety: safe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/void-tag-style`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Normalizes the writing style and tag-name casing of attributeless HTML void elements (`br`, `hr`, and `wbr`), supporting both `html5` (`<br>`) and `xhtml` (`<br />`) modes.

## Motivation & Safety

1. **Attributeless, non-closing void elements only**: Applies only to opening or self-closing forms of `br`, `hr`, and `wbr` when the site recognizes them as void elements (such as `<br>`, `<br/>`, `<br />`, `<BR  />`, and `<br\n/>`) and normalizes tag names to lowercase. Tags containing attributes, HTML comments, or templates/parameters (such as `<br class="clear" />`, `<br <!-- c --> />`, or `<br {{{1|}}} />`) are skipped.
2. **Skips closing tag forms**: Closing forms such as `</br>`, `</br/>`, `</hr>`, and `</wbr>` are outside the scope of style normalization and are left unchanged to avoid altering rendering semantics or overstepping into syntax fixes.
3. **Protects special contexts**: Automatically skips `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, and other extension tags as well as HTML comments.
4. **Disabled by default**: Because wiki communities differ in their preference between HTML5 and XHTML style, this rule is disabled by default under zero configuration and must be explicitly enabled in `rules`.

## Examples

### `html5` Mode (Default)

Before:

```wikitext
Line 1<br />Line 2<BR/>Line 3
<hr/>
LongWord<Wbr />Break
```

After:

```wikitext
Line 1<br>Line 2<br>Line 3
<hr>
LongWord<wbr>Break
```

### `xhtml` Mode

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const xhtml = tidy('Line 1<br>Line 2<hr/>Line 3<WBR>', {
    parserConfig: Parser.getConfig(),
    rules: {
        'style/void-tag-style': ['on', { style: 'xhtml' }],
    },
});
// xhtml.code === 'Line 1<br />Line 2<hr />Line 3<wbr />'
```

## Options

```ts
export type VoidTagStyle = 'html5' | 'xhtml';

export interface VoidTagStyleOptions {
    /**
     * Target writing style. Defaults to `"html5"`:
     * - `"html5"`: normalizes to `<br>`, `<hr>`, and `<wbr>`;
     * - `"xhtml"`: normalizes to `<br />`, `<hr />`, and `<wbr />`.
     */
    readonly style?: VoidTagStyle;
}
```
