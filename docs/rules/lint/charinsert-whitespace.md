---
ruleId: lint/charinsert-whitespace
category: lint
safety: safe
zeroConfigEnabled: false
defaultEnabled: true
supportsTidyAst: false
---

# `lint/charinsert-whitespace`

## Rule Details

Removes redundant whitespace around line breaks between content lines inside multiline `<charinsert>` extension tags.

## Motivation & Safety

`<charinsert>` splits insertable character items on whitespace. Extra whitespace around newlines between multiline entries (trailing whitespace on the preceding line and leading whitespace on the following line) does not produce meaningful character items, so removing it does not change rendered output. Leading whitespace on the first line and trailing whitespace on the last line are preserved.

> [!NOTE]
> This rule only takes effect when processing plain text with `tidy()` (or `tidier.tidy()`); calling `tidyAst()` skips this rule and emits a message in `warnings`.

## How to Enable

```ts
import { tidy } from 'wikitidy';

// Option 1: Enable the lint category
tidy('<charinsert>\n  a  \n  b  \n</charinsert>', {
    categories: { lint: 'on' },
});

// Option 2: Enable this rule individually
tidy('<charinsert>\n  a  \n  b  \n</charinsert>', {
    rules: { 'lint/charinsert-whitespace': 'on' },
});
```

## Examples

### Fixes

```ts
import { tidy } from 'wikitidy';

const input = '<charinsert>\n  a  \n  b  \n</charinsert>';
const result = tidy(input, { categories: { lint: 'on' } });
// result.code === '<charinsert>\n  a\nb  \n</charinsert>'
```

### Edge Cases (Not Triggered)

```ts
import { tidy } from 'wikitidy';

// Single-line <charinsert> tags or those inside protected contexts remain unchanged
tidy('<charinsert>a b</charinsert>', { categories: { lint: 'on' } });
tidy('<nowiki><charinsert>\n  a  \n  b  \n</charinsert></nowiki>', {
    categories: { lint: 'on' },
});
```
