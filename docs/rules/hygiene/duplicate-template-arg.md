---
ruleId: hygiene/duplicate-template-arg
category: hygiene
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `hygiene/duplicate-template-arg`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Removes earlier occurrences of repeated named arguments in regular template calls, keeping the last occurrence—by default only when every value in the duplicate group has identical source, or unconditionally under `mode: 'last'`.

## Motivation & Safety

When a template call supplies the same named parameter more than once, MediaWiki uses the last occurrence and ignores earlier ones, which often triggers duplicate-argument tracking categories and causes maintenance confusion. However, earlier occurrences may be accidental typos for a different parameter name or intentionally preserved historical values—especially when values differ—so removing them requires human review. For this reason, this rule is marked `unsafe` and disabled by default (even when both the `hygiene` category and `allowUnsafe: true` are enabled, it is not turned on automatically and must be explicitly enabled in `rules`).

1. **Deduplication modes and strict source comparison**:
    - `mode: 'identical'` (default): removes earlier occurrences only when every argument in the duplicate group has the exact same value source (including spaces and line breaks). Templates are not expanded and rendered output is not compared, so `{{T|x=A|x=B|x=A}}` and `{{T|x=A|x= A}}` are left unchanged.
    - `mode: 'last'`: discards all earlier occurrences in the duplicate group and keeps only the last one, even if the values differ or the last value is empty (for example, `{{T|x=A|x=}}` becomes `{{T|x=}}`).
    - In both modes, the kept last occurrence retains its original source and position, and all other arguments keep their original source and order.
2. **Regular templates with static, explicit, non-empty names only**:
    - Applies only to regular template calls (`{{...}}`). Parser functions (such as `{{#if:...}}` and `{{#invoke:...}}`) as well as `subst:` and `safesubst:` calls are skipped.
    - Parameter names are case-sensitive (`a` and `A` are distinct). Empty parameter names (`|=A`) and dynamic parameter names containing templates or parameters (`|{{k}}=A`, `|{{{k}}}=A`) are skipped.
3. **Positional argument and explicit numeric key protection**:
    - Anonymous positional arguments are never removed.
    - An explicit numeric key (such as `1=`) is deduplicated only when it does not conflict with a positional argument in the same template call; if a conflict exists (such as `{{T|1=A|X|1=B}}`), that key group is skipped while non-conflicting numeric or named groups in the same template are still processed independently.
4. **Protected contexts and comment preservation**:
    - Automatically skips `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, and HTML comments.
    - If removing an earlier argument would discard an HTML comment or any of the protected tags above (whether in the argument name, value, or a nested template), the entire duplicate group is skipped while other groups in the same template remain unaffected. Protected content inside the kept last occurrence does not block removal of earlier clean duplicates.
5. **Bottom-up processing for nested templates**:
    - Nested template calls are deduplicated before their enclosing templates, so `{{T|x={{U|a=1|a=1}}|x={{U|a=1}}}}` converges to `{{T|x={{U|a=1}}}}` in a single pass.

## Usage

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

// Default mode ('identical'): only deduplicate groups whose values match verbatim
tidy('{{T|name=A|name=A}}', {
    parserConfig: Parser.getConfig(),
    rules: { 'hygiene/duplicate-template-arg': 'on' },
});

// 'last' mode: always keep the last occurrence, even when values differ or the last value is empty
tidy('{{T|name=A|name=}}', {
    parserConfig: Parser.getConfig(),
    rules: { 'hygiene/duplicate-template-arg': ['on', { mode: 'last' }] },
});
```

## Examples

### `identical` Mode (Default)

Before:

```wikitext
{{T|name=A|name=A}}
{{T|a=A|b=1|a=B|b=1|a=A}}
{{T|x={{U|a=1|a=1}}|x={{U|a=1}}}}
{{T
| a =X
| b = y
|a=X
}}
```

After:

```wikitext
{{T|name=A}}
{{T|a=A|a=B|b=1|a=A}}
{{T|x={{U|a=1}}}}
{{T
| b = y
|a=X
}}
```

### `last` Mode

Before:

```wikitext
{{T|name=A|name=B}}
{{T|name=A|name=}}
{{T|1=A|X|1=B|2=A|2=B|a=1|a=2}}
{{T|a=A|a=<!--keep--><nowiki>B</nowiki>}}
```

After:

```wikitext
{{T|name=B}}
{{T|name=}}
{{T|1=A|X|1=B|2=B|a=2}}
{{T|a=<!--keep--><nowiki>B</nowiki>}}
```

### Unchanged edge cases

```wikitext
{{T|a=A|a=B|a=A}}
{{T|a=A|a= A}}
{{T|a=A|A=A}}
{{T|=A|=A}}
{{T|{{k}}=A|{{k}}=A}}
{{T|1=A|A|1=A}}
{{T|a=<!--keep-->A|a=<!--keep-->A}}
{{T|a<!--keep-->=A|a=A}}
{{#if:x|a=A|a=A}}
{{subst:T|a=A|a=A}}
<nowiki>{{T|a=A|a=A}}</nowiki>
```

## Options

```ts
export type DuplicateTemplateArgMode = 'identical' | 'last';

export interface DuplicateTemplateArgOptions {
    /**
     * Deduplication strategy for repeated named arguments. Defaults to `'identical'`:
     * - `'identical'`: removes earlier occurrences only when every value in the group has identical source;
     * - `'last'`: discards all earlier occurrences and keeps the last one, even if values differ or the last value is empty.
     */
    readonly mode?: DuplicateTemplateArgMode;
}
```
