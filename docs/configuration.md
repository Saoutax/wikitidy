# Configuration

`wikitidy` follows a layered configuration model inspired by modern linters: toggle whole rule categories via `categories`, control semantic safety boundaries via `allowUnsafe`, and override individual rules and options via `rules`.

Every entry point (`tidy`, `createTidier`, `tidyAst`) accepts an optional `TidyOptions` object:

```ts
import type { Config } from 'wikiparser-node';

export interface TidyOptions {
    readonly parserConfig?: Config;
    readonly categories?: Partial<Record<'style' | 'lint' | 'hygiene', 'on' | 'off'>>;
    readonly allowUnsafe?: boolean;
    readonly rules?: RulesConfig<RuleOptionsMap>;
}
```

## Site Configuration (`parserConfig`)

Pass a resolved `wikiparser-node` configuration (such as `Parser.getConfig()`) to enable rules that depend on site settings:

- **`tidy()`**: Uses the supplied `parserConfig` throughout the call.
- **`tidyAst()`**: Supply the same configuration that was used to parse the AST.
- **`createTidier()`**: Reuses the supplied `parserConfig` for both `tidy()` and `tidyAst()`.

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('[https://example.com   Example]', {
    parserConfig: Parser.getConfig(),
});
// result.code === '[https://example.com Example]'
```

> [!NOTE]
> If `parserConfig` is omitted, `tidy()` still parses input using the parser's current configuration and `tidyAst()` still processes the supplied AST, while site-dependent edits (such as external link spacing) are skipped and the affected rules are reported in `result.warnings`. All other applicable edits run as usual.

---

## Category Switches (`categories`)

All built-in rules belong to one of three focused categories. Calling `tidy(wikitext)` with no options is equivalent to enabling only `style`:

| Category  | Default | Purpose                                                                           |
| --------- | ------- | --------------------------------------------------------------------------------- |
| `style`   | `'on'`  | Whitespace, blank-line, and layout formatting without changing syntax structure   |
| `lint`    | `'off'` | Unambiguous syntax error fixes (skips ambiguous markup requiring human judgment)  |
| `hygiene` | `'off'` | General redundant syntax simplification and deduplication (e.g., redundant pipes) |

Example — enable all safe categories:

```ts
import { tidy } from 'wikitidy';

const result = tidy(wikitext, {
    categories: {
        style: 'on', // already 'on' by default; may be omitted
        lint: 'on',
        hygiene: 'on',
    },
});
```

Example — disable default `style` formatting and run only `lint` fixes:

```ts
const result = tidy(wikitext, {
    categories: {
        style: 'off',
        lint: 'on',
    },
});
```

---

## Safety Levels (`allowUnsafe`)

Each rule declares a `safety` level:

- **`'safe'`**: Preserves MediaWiki rendering semantics and makes no site-specific assumptions.
- **`'unsafe'`**: May affect edge-case rendering semantics or rely on heuristic boundaries.

By default, `allowUnsafe` is `false`. Even when a category is `'on'`, its `unsafe` rules remain disabled unless one of the following holds:

1. `allowUnsafe: true` is set globally;
2. The rule is explicitly enabled in `rules` with `'on'` or `['on', options]`.

```ts
const result = tidy(wikitext, {
    categories: { lint: 'on', hygiene: 'on' },
    allowUnsafe: true,
});
```

> [!NOTE]
> `allowUnsafe: true` only auto-enables `unsafe` rules whose category is active and whose metadata marks them as enabled with their category. All currently built-in `unsafe` rules are disabled by default and still need to be turned on explicitly via `rules`.

---

## Per-Rule Overrides (`rules`)

The `rules` object maps rule IDs (`<category>/<name>`) to one of three forms:

| Value             | Meaning                                                  |
| ----------------- | -------------------------------------------------------- |
| `'on'`            | Force-enable the rule with its default options           |
| `'off'`           | Force-disable the rule                                   |
| `['on', options]` | Force-enable the rule and pass a custom `options` object |

### Precedence & Resolution

When a category is active, a rule is automatically enabled if all three conditions hold:

1. Its category is set to `'on'`;
2. Its safety level is `'safe'`, or `allowUnsafe: true` is set;
3. The rule is marked as **Enabled with category: Yes** in its documentation.

The `rules` override map is applied afterward:

- **`'on'` or `['on', options]`**: **Force-enables** the rule regardless of its category switch, `allowUnsafe`, or category default.
- **`'off'`**: **Always disables** the rule even if its category is `'on'`.

### Example: Enable a Single Rule Without Its Category

```ts
import { tidy } from 'wikitidy';

const result = tidy('[[Help|Help]]', {
    // Disable default style formatting and run only one hygiene rule
    categories: { style: 'off' },
    rules: {
        'hygiene/redundant-link-pipe': 'on',
    },
});
```

### Example: Pass Custom Rule Options

```ts
import { tidy } from 'wikitidy';

const result = tidy('== Heading ==', {
    rules: {
        'style/heading-space': ['on', { spacing: 'never' }],
    },
});
// result.code === '==Heading=='
```

---

## Option Validation & Fail-Fast Behavior

`wikitidy` never silently ignores invalid configuration. Calling `tidy`, `createTidier`, or `tidyAst` immediately throws a `RangeError` (or `TypeError` for invalid rule option types) when:

- `categories` contains an unknown category key or a value other than `'on'` / `'off'`;
- `allowUnsafe` is neither a boolean nor `undefined`;
- `rules` references an unregistered rule ID (`RangeError: Unknown rule: <id>`);
- `rules[id]` is not `'on'`, `'off'`, or an `['on', object]` tuple;
- A rule option fails validation (e.g., `spacing` in `style/heading-space` is neither `'always'` nor `'never'`).

---

## Common Configuration Presets

### 1. Zero-Config: Formatting Only (Default)

```ts
tidy(wikitext);
```

### 2. Full Safe Tidying (Recommended for General Cleanup)

```ts
tidy(wikitext, {
    categories: {
        lint: 'on',
        hygiene: 'on',
    },
});
```

### 3. Compact Headings + Full Safe Tidying

```ts
tidy(wikitext, {
    categories: {
        lint: 'on',
        hygiene: 'on',
    },
    rules: {
        'style/heading-space': ['on', { spacing: 'never' }],
    },
});
```
