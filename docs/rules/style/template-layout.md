---
ruleId: style/template-layout
category: style
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `style/template-layout`

## Rule Details

Formats regular templates that meet a parameter-count threshold into multi-line layouts with normalized parameter separators, supporting three presets (`spaced`, `aligned`, and `compact`), include/exclude filters, additional custom separators (such as `::`), and fine-grained whitespace options.

## Motivation & Safety

1. **Triggered by parameter-count threshold**: Formats templates into multi-line layouts starting at `6` parameters by default (configurable via `minParams` to any integer `>= 1`). Templates with fewer parameters than the threshold are left untouched.
2. **Native `=` always supported, plus custom separators**: MediaWiki's native `=` named parameters are always recognized and formatted. For templates that use non-standard separators such as `::` due to site constraints, additional separators can be configured via `customSeparators` or `templateCustomSeparators`; when native `=` and custom separators are mixed in the same template, they participate in formatting and alignment together. Custom separators never falsely match text nested inside links, files, sub-templates, HTML comments, or `<nowiki>`.
3. **Anonymous parameters and `unsafe` classification**: In MediaWiki, leading and trailing whitespace and newlines in regular anonymous parameters—as well as in parameters using custom separators—are passed verbatim to the template. Modifying surrounding whitespace may alter the rendered output of templates that do not trim whitespace themselves, so this rule is marked `unsafe` and disabled by default; it must be explicitly enabled in `rules`. By default (`allowAnonymous: false`), templates containing regular anonymous parameters are skipped. When `allowAnonymous: true` is enabled, each regular anonymous parameter is placed on its own line while preserving its inner whitespace.
4. **Scope and protected contexts**: Applies only to regular templates (`{{...}}`), excluding parser functions and magic words such as `{{#invoke:...}}`. Recursively formats nested templates in permitted contexts (such as body text, `<ref>`, table cells, list items, outer template parameter values, and file captions). Automatically skips `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, HTML comments, line-oriented tags (`<gallery>`, `<imagemap>`, `<charinsert>`, `<inputbox>`), as well as templates inside headings, link targets, external links, HTML/table attributes, and outer template names or parameter keys.
5. **Preserves multi-line parameter values and line-start block syntax**: When a parameter value starts with a newline (such as a list `*`, definition list `;`/`:`, escaped table, or section heading), that leading newline is preserved instead of collapsed onto the same line. HTML comments inside template names and parameters remain intact, and templates with multi-line parameter keys are conservatively skipped.

## Examples

### Default Mode (`spaced`)

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Example|a=1|bc=2}}', {
    rules: {
        'style/template-layout': ['on', { minParams: 2 }],
    },
});
```

After:

```wikitext
{{Example
|a = 1
|bc = 2
}}
```

### Nested Template Indentation

Each ancestor that qualifies for formatting adds `nestedIndent` spaces (default `2`). Excluded templates and those below `minParams` add no indentation. Their eligible children still receive formatting. Set `nestedIndent` to `0` to restore uniform indentation.

`pipeIndent` adds a base indent only to parameter pipes. A closing `}}` on its own line takes only the nesting indent. With `closingNewline: false`, it stays beside the last value. This example uses `pipeIndent: 1`.

```ts
import { tidy } from 'wikitidy';

tidy('{{Outer|a=1|b={{Inner|x=2|y=3}}}}', {
    rules: {
        'style/template-layout': ['on', { minParams: 2, pipeIndent: 1, nestedIndent: 2 }],
    },
});
```

```wikitext
{{Outer
 |a = 1
 |b = {{Inner
   |x = 2
   |y = 3
  }}
}}
```

### Aligned Separator Start Positions (`aligned`)

By default, alignment uses East Asian visual column widths (full-width and CJK characters count as 2 columns; half-width characters count as 1 column):

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Infobox|名称=测试|name=test|a=1}}', {
    rules: {
        'style/template-layout': ['on', { minParams: 2, style: 'aligned' }],
    },
});
```

After:

```wikitext
{{Infobox
|名称 = 测试
|name = test
|a    = 1
}}
```

### Include/Exclude Lists and Custom Separators (`::`)

Native `=` and custom separators such as `::` can be mixed within the same template and aligned together:

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Infobox|a=1|long::2|中文=3}}', {
    rules: {
        'style/template-layout': [
            'on',
            {
                minParams: 2,
                style: 'aligned',
                include: ['Infobox', /^Navbox/],
                exclude: ['Navbox_draft'],
                templateCustomSeparators: {
                    Infobox: ['::'],
                },
            },
        ],
    },
});
```

After:

```wikitext
{{Infobox
|a    = 1
|long :: 2
|中文 = 3
}}
```

### Fine-Grained Whitespace and Indentation Control

```ts
import { tidy } from 'wikitidy';

const result = tidy('{{Example|a=1|bc=2}}', {
    rules: {
        'style/template-layout': [
            'on',
            {
                minParams: 2,
                style: 'aligned',
                pipeIndent: 2,
                spaceAfterPipe: true,
                spaceBeforeSeparator: 2,
                spaceAfterSeparator: 2,
                closingNewline: false,
            },
        ],
    },
});
```

After:

```wikitext
{{Example
  | a   =  1
  | bc  =  2}}
```

## Options

```ts
export type TemplateLayoutStyle = 'spaced' | 'aligned' | 'compact';

export type TemplateKeyWidthMode = 'east-asian' | 'code-point';

export type TemplateMatcher = string | RegExp;

export interface TemplateLayoutOptions {
    /**
     * Minimum total parameter count (including anonymous parameters, must be an integer `>= 1`)
     * required to trigger multi-line formatting. Defaults to `6`.
     * Templates with fewer parameters than this threshold are left untouched.
     */
    readonly minParams?: number;
    /**
     * Formatting preset. Defaults to `'spaced'`:
     * - `'spaced'`: 1 space before and after the separator by default (`|a = 1`);
     * - `'aligned'`: aligns separator start positions to the longest key in the template (`|a  = 1` / `|bc = 2`);
     * - `'compact'`: no spaces before or after the separator by default (`|a=1`).
     *
     * Preset spacing defaults can be overridden with `spaceBeforeSeparator` / `spaceAfterSeparator`.
     */
    readonly style?: TemplateLayoutStyle;
    /**
     * Width calculation method for parameter keys in `'aligned'` mode. Defaults to `'east-asian'`
     * (CJK and full-width characters count as 2 columns, half-width as 1); can also be set to `'code-point'`.
     */
    readonly keyWidthMode?: TemplateKeyWidthMode;
    /**
     * Allowlist of templates eligible for formatting; unrestricted when empty or omitted.
     * When combined with `exclude`, only templates matching `include` and not matching `exclude` are formatted.
     */
    readonly include?: readonly TemplateMatcher[];
    /** Denylist of templates excluded from formatting; takes precedence over `include`. */
    readonly exclude?: readonly TemplateMatcher[];
    /**
     * Additional global key-value separators recognized alongside native `=` (such as `['::']`).
     * Defaults to an empty array. Native `=` parameters always remain active; separators must not contain whitespace, `=`, or `|`.
     */
    readonly customSeparators?: readonly string[];
    /**
     * Per-template overrides for custom separators (keys are template names normalized under the current site rules;
     * values are a single separator or an array of separators; pass an empty array `[]` to disable global `customSeparators` for a specific template).
     */
    readonly templateCustomSeparators?: Readonly<Record<string, string | readonly string[]>>;
    /**
     * Whether templates containing regular anonymous parameters are eligible for formatting. Defaults to `false`.
     * When `false`, templates with regular anonymous parameters are skipped; when `true`, each regular anonymous parameter occupies its own line with inner whitespace preserved.
     */
    readonly allowAnonymous?: boolean;
    /** Base spaces before each pipe. Must be a non-negative integer. Defaults to `0`. */
    readonly pipeIndent?: number;
    /** Extra spaces per eligible ancestor. Must be a non-negative integer. Defaults to `2`. */
    readonly nestedIndent?: number;
    /** Whether to keep a single space after the pipe `|` (does not apply to regular anonymous parameters). Defaults to `false`. */
    readonly spaceAfterPipe?: boolean;
    /**
     * Number of spaces before the separator (must be an integer `>= 0`); in `'aligned'` mode, this is the minimum gap between the longest key and the separator.
     * Defaults based on `style`: `0` for `'compact'`, `1` for `'spaced'` and `'aligned'`.
     */
    readonly spaceBeforeSeparator?: number;
    /**
     * Number of spaces after the separator (must be an integer `>= 0`).
     * Defaults based on `style`: `0` for `'compact'`, `1` for `'spaced'` and `'aligned'`.
     */
    readonly spaceAfterSeparator?: number;
    /** Whether to retain `spaceAfterSeparator` trailing spaces after the separator when a parameter value is empty. Defaults to `false`. */
    readonly trailingSpaceOnEmptyValue?: boolean;
    /** Whether the closing `}}` is placed on its own line. Defaults to `true` (when `false`, it is placed directly after the last parameter). */
    readonly closingNewline?: boolean;
}
```
