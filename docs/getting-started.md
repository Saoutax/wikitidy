# Getting Started

Try built-in rules directly in your browser via the [Playground](./playground.md) — no installation required.

## Installation & Requirements

- **Node.js**: `^22.13.0 || >=24.11.0`
- **Package manager**: `pnpm` is recommended
- **Peer dependency**: `wikiparser-node` (`^2.1.0`, installed automatically by modern package managers)

```sh
pnpm add wikitidy
```

`wikitidy` is a strictly synchronous ESM package (`"type": "module"`) with zero runtime dependencies. Its `exports` field provides both `import` and `default` conditions, supporting both ESM `import` and Node's `require(esm)`.

---

## Using `wikiparser-node` Site Configurations

`wikitidy` is strictly **site-independent**: it never mutates global `Parser.config` and never hardcodes namespace aliases or magic words from Wikipedia or any third-party MediaWiki installation.

Configure `wikiparser-node` as usual before calling `tidy()`, and pass [`parserConfig`](configuration.md#site-configuration-parserconfig) (such as `Parser.getConfig()`) to enable site-dependent edits:

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

// Let the caller choose the target wiki parser config (e.g., enwiki, zhwiki, or a custom config)
Parser.config = 'enwiki';

const result = tidy('[[Page|Page]] and [[Category:Docs|Category:Docs]]', {
    parserConfig: Parser.getConfig(),
    categories: { hygiene: 'on' },
});

console.log(result.code);
// [[Page]] and [[Category:Docs|Category:Docs]]
```

> [!NOTE]
> In the example above, `Parser.config` identifies `Category:` as a category namespace link rather than an ordinary wikilink, so `hygiene/redundant-link-pipe` automatically skips it. When working with a specific language edition or self-hosted MediaWiki site, setting the matching `Parser.config` ensures rules accurately recognize local namespaces and parser syntax.

---

## Choosing an API: `tidy` vs `createTidier` vs `tidyAst`

| Use Case                                | Recommended API           | Description                                                                 |
| --------------------------------------- | ------------------------- | --------------------------------------------------------------------------- |
| Tidying a single wikitext string        | `tidy(wikitext, options)` | Resolves `options` per call and runs all enabled rules                      |
| Processing many documents in a batch    | `createTidier(options)`   | Resolves `options` once and returns a reusable `{ tidy, tidyAst }` instance |
| Transforming an already-parsed AST root | `tidyAst(root, options)`  | Mutates the provided `Token` root in place to avoid re-parsing              |

### In-Place AST Tidying with `tidyAst`

If your workflow already holds a `Token` produced by `Parser.parse()` (for example, inside a custom script or plugin pipeline), call `tidyAst()` directly and pass the same [`parserConfig`](configuration.md#site-configuration-parserconfig) used to parse it:

```ts
import Parser from 'wikiparser-node';
import { tidyAst } from 'wikitidy';

const parserConfig = Parser.getConfig();
const root = Parser.parse('==Heading==\n[[Example|Example]]', false, undefined, parserConfig);

const result = tidyAst(root, {
    parserConfig,
    categories: { hygiene: 'on' },
});

console.log(result.code);
// == Heading ==
// [[Example]]

// The original AST node has been updated in place
console.log(root.toString() === result.code); // true
```

> [!IMPORTANT]
> `tidyAst()` only runs AST-based rules. If your configuration enables rules that operate on raw source text (for example via `categories: { lint: 'on' }`), those rules are skipped and reported in `result.warnings`. Use `tidy()` to run the complete rule set.

---

## Safety Boundaries & Idempotency

- **Protected contexts**: Aside from render-equivalent normalization of invisible control characters (`\0`, `\x7F`) and line endings (`\r` → `\n`) before parsing, all rules skip the contents of `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments (`<!-- ... -->`), and avoid accidentally introducing or removing leading spaces that trigger `<pre>` blocks.
- **Single-pass idempotency**: Every `safe` rule produces identical output when executed repeatedly (`tidy(tidy(text).code).code === tidy(text).code`). Certain explicitly enabled `unsafe` rules (such as `lint/unescaped-query-equal`) converge to a stable output within bounded passes.
