---
layout: home

hero:
    name: wikitidy
    text: Format, safely fix, and clean up MediaWiki wikitext.
    tagline: Site-independent, idempotent, and zero-config safe by default — powered by wikiparser-node.
    actions:
        - theme: brand
          text: Get Started
          link: /getting-started
        - theme: alt
          text: Browse Rules
          link: /rules/
        - theme: alt
          text: API Reference
          link: /api

features:
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 0 0 18 13.5 13.5 0 0 0 0-18"/></svg>'
      title: Site-Independent
      details: Never mutates global Parser.config and makes zero hardcoded assumptions about namespaces, magic words, or templates.
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/></svg>'
      title: Tiered Rule System
      details: Cleanly separates style formatting, unambiguous lint fixes, and syntax hygiene — toggle by category or rule.
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Z"/><path d="m9.5 12 1.8 1.8 3.5-3.8"/></svg>'
      title: Safe Zero-Config Defaults
      details: Only safe, non-opinionated style rules run out of the box. Lint, hygiene, opinionated, and unsafe rules are opt-in.
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>'
      title: Idempotent & Context-Aware
      details: 'Safe rules are single-pass idempotent and preserve &lt;nowiki&gt;, &lt;pre&gt;, &lt;syntaxhighlight&gt;, &lt;poem&gt;, &lt;math&gt;, and comments.'
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>'
      title: Sync & Zero Runtime Deps
      details: 'Pure synchronous APIs with sideEffects: false and wikiparser-node as a peer dependency for clean bundling.'
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M12 7.5v4m0 0-4.5 4.3M12 11.5l4.5 4.3"/></svg>'
      title: In-Place AST Tidying
      details: Use tidy() for plain text, createTidier() for batches, or tidyAst() to transform an existing AST root in place.
---

<HomeOverview>
<template #install>

```sh
pnpm add wikitidy
```

</template>
<template #usage>

```ts
import { tidy } from 'wikitidy';

const result = tidy('==Overview==\n*Item   ', {
    categories: { lint: 'on', hygiene: 'on' },
});

console.log(result.code);
// == Overview ==
// * Item
```

</template>
</HomeOverview>
