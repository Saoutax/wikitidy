---
ruleId: lint/invalid-self-closing-tag
category: lint
safety: unsafe
zeroConfigEnabled: false
defaultEnabled: false
supportsTidyAst: true
---

# `lint/invalid-self-closing-tag`

> [!NOTE]
> Requires [`parserConfig`](../../configuration.md#site-configuration-parserconfig) to apply edits.

## Rule Details

Expands invalid self-closing tags for non-void HTML5 elements in wikitext into paired empty tags (for example, expanding `<div style="clear:both" />` into `<div style="clear:both"></div>` and `<span id="anchor" />` into `<span id="anchor"></span>`), corresponding to MediaWiki Linter's `self-closed-tag` error.

## Motivation & Safety

In legacy wikitext, self-closing forms such as `<div style="clear:both" />` and `<span id="anchor" />` were commonly used to clear floats or place anchors. Under modern HTML5 and MediaWiki (RemexHtml) parsing semantics, the self-closing slash on non-void elements is ignored, causing `<div />` to be parsed as an unclosed start tag that wraps subsequent content. Expanding it into `<div></div>` changes the DOM nesting of following content, so this rule is marked as `unsafe` and disabled by default (it will not be enabled automatically even when both the `lint` category and `allowUnsafe` are enabled; it must be enabled explicitly under `rules`).

Visible behavior and safety boundaries during expansion:

- **Preserves attributes and tag casing**: All original attributes, comments, and template parameters are preserved, and the generated closing tag matches the casing of the original start tag (for example, `<SPAN class="x" />` expands to `<SPAN class="x"></SPAN>`). Only trailing horizontal whitespace separating the tag content from `/>` is removed; existing line breaks inside the tag remain unchanged.
- **Skips valid void and flexible elements**: Dynamically identifies and skips HTML5 void elements (such as `<br />`, `<hr />`, `<wbr />`, `<meta />`, and `<link />`) as well as flexible elements whose closing tag can be omitted (such as `<li />`, `<dt />`, and `<dd />`) based on the current site parser configuration.
- **Skips `<p />`**: In legacy pages, `<p />` was frequently misused as a line break or paragraph spacer. Because expanding it to `<p></p>` versus rewriting it as `<br />` is semantically ambiguous, it is always left unchanged.
- **Clear division of responsibilities with related self-closing rules**:
    - Tags that are both closing and self-closing (such as `</b/>` and `</div/>`) are left unchanged and handled by [`lint/self-closing-end-tag`](self-closing-end-tag.md);
    - When an unclosed start tag with the same name already appears earlier on the same line, an attribute-free (including whitespace-only) self-closing tag (such as `<small>text<small/>` or `<span>text<span />`) is always skipped rather than expanded, avoiding turning a mistyped closing tag into `<small>text<small></small>`. For example, `<span>before<span id="anchor" />after<span />` becomes `<span>before<span id="anchor"></span>after<span />`: the attributed tag is expanded, while the final attribute-free tag stays unchanged because the initial `<span>` is still open. If [`lint/misplaced-self-closing-tag`](misplaced-self-closing-tag.md) is also enabled, common mistyped inline formatting tags are fixed into closing tags first.
- **Protected contexts**: Automatically skips `<nowiki>`, `<pre>`, `<syntaxhighlight>`, `<poem>`, `<math>`, HTML comments, and transclusion control tags such as `<includeonly>`, `<noinclude>`, and `<onlyinclude>`. Extension tags such as `<ref name="a" />` themselves are unaffected, while invalid self-closing HTML tags inside their regular wikitext content (such as `<ref><span id="a" /></ref>`) are still expanded normally.

## How to Enable

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

tidy('<div style="clear:both" /><span id="anchor" />', {
    parserConfig: Parser.getConfig(),
    rules: { 'lint/invalid-self-closing-tag': 'on' },
});
```

## Examples

### Fixes

Before:

```wikitext
<div style="clear:both" />
<span id="anchor" />
<div/>
<SPAN class="x" />
```

After:

```wikitext
<div style="clear:both"></div>
<span id="anchor"></span>
<div></div>
<SPAN class="x"></SPAN>
```

### Edge Cases (Not Triggered)

```wikitext
<br />
<hr />
<wbr />
<li />
<dt />
<dd />
<p />
</div/>
<small>text<small/>
<span>text<span />
<nowiki><div style="clear:both" /></nowiki>
<!-- <span id="a" /> -->
<ref name="a" />
<includeonly><div style="clear:both" /></includeonly>
```
