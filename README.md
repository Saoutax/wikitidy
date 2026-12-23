# wikitidy

English | [简体中文](README.zh-CN.md)

[![npm version](https://img.shields.io/npm/v/wikitidy)](https://www.npmjs.com/package/wikitidy)
[![npm downloads](https://img.shields.io/npm/dt/wikitidy)](https://www.npmjs.com/package/wikitidy)
[![CI](https://img.shields.io/github/actions/workflow/status/Saoutax/wikitidy/ci.yaml?branch=main&label=CI)](https://github.com/Saoutax/wikitidy/actions/workflows/ci.yaml)
[![Docs](https://img.shields.io/badge/docs-VitePress-2563eb)](https://saoutax.github.io/wikitidy/)
[![License](https://img.shields.io/github/license/Saoutax/wikitidy)](LICENSE)

Format, safely fix, and clean up MediaWiki wikitext.

Site-independent, idempotent, and zero-config safe by default — powered by [`wikiparser-node`](https://github.com/bhsd-harry/wikiparser-node).

> [!WARNING]
> This project is in early development (`0.x`). Public APIs, rule IDs, configuration options, and default behaviors may change in breaking ways before `1.0.0`.

## Key Features

- **Site-Independent**: Never mutates global `Parser.config`, and makes no hardcoded assumptions about site-specific magic words, namespace IDs, or templates — your parser configuration is always respected.
- **Tiered Rule System**: Rules are organized into formatting (`style`), unambiguous syntax fixes (`lint`), and redundant syntax cleanup (`hygiene`), configurable per category or per rule.
- **Safe Zero-Config Defaults**: Out of the box, only safe, non-opinionated `style` rules are enabled. `lint`, `hygiene`, `unsafe`, and opinionated rules require explicit opt-in.
- **Idempotent & Context-Aware**: Every `safe` rule is single-pass idempotent (repeated runs produce identical output; certain explicitly enabled `unsafe` rules converge to a stable output in bounded passes). Aside from render-equivalent normalization of invisible control characters (`\0`, `\x7F`) and line endings (`\r` → `\n`), protected contexts (`<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments) are automatically preserved.
- **Synchronous & Zero Runtime Dependencies**: All public APIs are strictly synchronous with `sideEffects: false`. `wikiparser-node` is declared as a peer dependency so callers stay in control of its version and configuration.

## Installation

Requires Node.js `^22.13.0 || >=24.11.0`:

```sh
pnpm add wikitidy
```

`wikiparser-node` (`^2.1.0`) is declared in `peerDependencies` and installed automatically by modern package managers. If peer auto-installation is disabled in your environment, install `wikiparser-node` alongside `wikitidy`.

## Quick Start

### Zero-Config Tidying

By default, safe `style` rules are active (such as heading spacing, list marker spacing, external link spacing, and trailing whitespace cleanup):

```ts
import { tidy } from 'wikitidy';

const result = tidy('==Overview==\nBody text.   ');

console.log(result.code);
// == Overview ==
// Body text.

console.log(result.changed); // true
console.log(result.appliedRules); // ['style/heading-space', 'style/trailing-whitespace']
console.log(result.warnings); // []
```

### Enabling More Categories and Rules

Enable `lint` and `hygiene` via `categories`, or configure individual rules and their options via `rules`:

```ts
import { tidy } from 'wikitidy';

const input = [
    '==Lead<!--keep-->==',
    'Here is <b>bold</b/>, [[Example|Example]], [[#Section|#Section]], and <nowiki>==keep==</nowiki>.',
].join('\n');

const result = tidy(input, {
    categories: {
        lint: 'on',
        hygiene: 'on',
    },
    rules: {
        'style/heading-space': ['on', { spacing: 'always' }],
    },
});

console.log(result.code);
// == Lead<!--keep--> ==
// Here is <b>bold</b>, [[Example]], [[#Section|#Section]], and <nowiki>==keep==</nowiki>.

console.log(result.appliedRules);
// ['lint/self-closing-end-tag', 'hygiene/redundant-link-pipe', 'style/heading-space']
```

### Reusing a Resolved Configuration

When processing many pages, call `createTidier()` once to avoid repeating option validation and rule resolution on every document:

```ts
import { createTidier } from 'wikitidy';

const tidier = createTidier({
    categories: { lint: 'on', hygiene: 'on' },
});

const pages = ['==One==', '==Two=='];
const results = pages.map(text => tidier.tidy(text));
```

> [!NOTE]
> Pass [`parserConfig`](docs/configuration.md#site-configuration-parserconfig) (for example `Parser.getConfig()`) to enable edits that depend on site configuration. When using `tidyAst()`, pass the same configuration used to parse the document. If omitted, `wikitidy` skips those edits and reports the affected rules in `result.warnings`.

## Documentation

Online docs: <https://saoutax.github.io/wikitidy/>

Try built-in rules, customize rule options, and copy the resulting API configuration in the [Playground](https://saoutax.github.io/wikitidy/playground) — everything runs locally in your browser.

| Guide                                      | Description                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| [Getting Started](docs/getting-started.md) | Installation, `wikiparser-node` site configuration, and choosing the right API |
| [Configuration](docs/configuration.md)     | `categories`, `allowUnsafe`, per-rule overrides, and option validation         |
| [API Reference](docs/api.md)               | `tidy`, `createTidier`, `tidyAst`, and complete TypeScript types               |
| [Rules Reference](docs/rules/README.md)    | Rule categories, safety levels, and the full list of built-in rules            |

## License

[GPL-3.0-or-later](LICENSE)
