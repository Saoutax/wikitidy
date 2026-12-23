# API Reference

All public functions and TypeScript types are exported from the package entry point `wikitidy`.

## Functions

### `tidy(wikitext, options?)`

Runs the full tidying pipeline on a plain `wikitext` string. See [Configuration](configuration.md) for `options`.

```ts
function tidy(wikitext: string, options?: TidyOptions): TidyResult;
```

```ts
import { tidy } from 'wikitidy';

const res = tidy('==Heading==\n[[Example|Example]]', {
    categories: { hygiene: 'on' },
});
```

---

### `createTidier(options?)`

Validates and resolves `options` once (throwing immediately on invalid configuration) and returns a reusable `Tidier` instance — ideal for batch-processing multiple documents.

```ts
function createTidier(options?: TidyOptions): Tidier;
```

```ts
import Parser from 'wikiparser-node';
import { createTidier } from 'wikitidy';

const parserConfig = Parser.getConfig();
const tidier = createTidier({
    parserConfig,
    categories: { lint: 'on', hygiene: 'on' },
});

const r1 = tidier.tidy('==One==');
const r2 = tidier.tidyAst(Parser.parse('==Two==', false, undefined, parserConfig));
```

---

### `tidyAst(root, options?)`

Tidies an already-parsed AST root node in place (mutating the child nodes of `root`).

Protected nodes (such as HTML comments or `<poem>`) and their descendants are left unchanged; rules that need to replace the passed node itself leave it unchanged (pass its containing node instead); page-level category rules run only on a full document root.

To enable site-dependent edits, pass the same [`parserConfig`](configuration.md#site-configuration-parserconfig) used to parse the document; otherwise those edits are skipped and reported in `result.warnings`.

```ts
function tidyAst(root: Token, options?: TidyOptions): TidyResult;
```

> [!WARNING]
> `tidyAst()` only supports AST-based rules. If your configuration enables rules that depend on raw source text (for example via `categories: { lint: 'on' }`), those rules are skipped and a warning is added to `result.warnings`:
>
> `tidyAst() skipped the lint-fix phase; use tidy() or disable: lint/self-closing-end-tag`

---

## Return Value & Core Types

### `TidyResult`

```ts
export interface TidyResult {
    /** The tidied wikitext output. */
    readonly code: string;
    /** Whether `code` differs from the input. */
    readonly changed: boolean;
    /** IDs of rules that actually modified the document, in execution order. */
    readonly appliedRules: readonly string[];
    /** Non-fatal human-readable notices (e.g., rules skipped by `tidyAst` or overlapping patches). */
    readonly warnings: readonly string[];
}
```

### `Tidier`

```ts
export interface Tidier {
    /** Runs full tidying on a plain wikitext string. */
    tidy(wikitext: string): TidyResult;
    /** Runs AST tidying in place on an already-parsed AST root. */
    tidyAst(root: Token): TidyResult;
}
```

### `Token`

Represents the AST node type produced by `wikiparser-node`, inferred from the return type of `Parser.parse()`:

```ts
export type Token = ReturnType<Parser['parse']>;
```

---

## Exported Type Reference

In addition to `tidy`, `createTidier`, `tidyAst`, `TidyResult`, `Tidier`, and `Token`, `wikitidy` exports the following TypeScript types for strict configuration typing:

- `TidyOptions` — Top-level options type bound to the built-in `RuleOptionsMap`.
- `RuleCategory` — `'style' | 'lint' | 'hygiene'`
- `RuleSafety` — `'safe' | 'unsafe'`
- `RulePhase` — Execution phase type (`'lint-fix' | 'ast-fix' | 'ast-format'`)
- `RuleSwitch` — `'on' | 'off'`
- `RuleConfig<TOptions>` — `RuleSwitch | readonly ['on', TOptions]`
- `RuleOptions` — `Readonly<Record<string, unknown>>`
- `RulesConfig<TRules>` — Rule override map keyed by rule ID
- `RuleOptionsMap` — Map from every built-in rule ID to its option interface
- `BlankLineCount`, `HeadingBlankLinesOptions` — Option types for `style/heading-blank-lines`
- `HeadingSpaceOptions`, `HeadingSpaceSpacing` — Option types for `style/heading-space`
- `ListMarkerSpaceOptions` — Option type for `style/list-marker-space`
- `MaxBlankLinesOptions` — Option type for `style/max-blank-lines`
- `TemplateKeyWidthMode`, `TemplateLayoutOptions`, `TemplateLayoutStyle`, `TemplateMatcher` — Option types for `style/template-layout` (`TemplateMatcher` is also used by `style/template-name`)
- `TemplateNameFirstLetter`, `TemplateNameOptions`, `TemplateNameSeparator` — Option types for `style/template-name`
- `CategoryStyle`, `TrailingCategoriesOptions` — Option types for `style/trailing-categories`
- `VoidTagStyle`, `VoidTagStyleOptions` — Option types for `style/void-tag-style`
