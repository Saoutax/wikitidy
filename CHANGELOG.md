# Changelog

## v0.5.1

[compare changes](https://github.com/Saoutax/wikitidy/compare/v0.5.0...v0.5.1)

### 🚀 Enhancements

- **rules:** Support configurable indentation for nested templates ([60f8483](https://github.com/Saoutax/wikitidy/commit/60f8483))

### 📖 Documentation

- Drop mandatory README updates from agent guidelines ([4d0bd3f](https://github.com/Saoutax/wikitidy/commit/4d0bd3f))

## v0.5.0

[compare changes](https://github.com/Saoutax/wikitidy/compare/v0.4.1...v0.5.0)

### 🚀 Enhancements

- **core:** Add explicit parserConfig option for site-dependent edits ([3fd34ec](https://github.com/Saoutax/wikitidy/commit/3fd34ec))

### 🔥 Performance

- **rules:** Speed up lint-fix offset lookups with indexed AST locator ([d9ffc29](https://github.com/Saoutax/wikitidy/commit/d9ffc29))

### 🏡 Chore

- **bench:** Add Vitest performance benchmark suite ([23203a4](https://github.com/Saoutax/wikitidy/commit/23203a4))

## v0.4.1

[compare changes](https://github.com/Saoutax/wikitidy/compare/v0.4.0...v0.4.1)

### 🔥 Performance

- **core:** Reuse the default execution plan ([6bc2f6b](https://github.com/Saoutax/wikitidy/commit/6bc2f6b))

### 🩹 Fixes

- **rules:** Keep last same-valued table attribute in duplicate-attribute ([13a393c](https://github.com/Saoutax/wikitidy/commit/13a393c))
- **core:** Validate explicit configuration properties ([9fbb1e8](https://github.com/Saoutax/wikitidy/commit/9fbb1e8))
- **rules:** Preserve parsing and AST boundaries ([509fd25](https://github.com/Saoutax/wikitidy/commit/509fd25))
- **docs:** Preserve Markdown body after empty frontmatter ([97bbd76](https://github.com/Saoutax/wikitidy/commit/97bbd76))
- **playground:** Show missing final newlines in diffs ([6ce04dd](https://github.com/Saoutax/wikitidy/commit/6ce04dd))

### 💅 Refactors

- Optimize hot paths, simplify rules, and harden validation ([65811b0](https://github.com/Saoutax/wikitidy/commit/65811b0))
- **rules:** Simplify empty list range checks ([646684b](https://github.com/Saoutax/wikitidy/commit/646684b))
- **core:** Tighten rule typing and reuse upstream token types ([c116ab4](https://github.com/Saoutax/wikitidy/commit/c116ab4))

### 🏡 Chore

- Resolve oxlint warnings and simplify rule helpers ([cbc5f1f](https://github.com/Saoutax/wikitidy/commit/cbc5f1f))

## v0.4.0

[compare changes](https://github.com/Saoutax/wikitidy/compare/v0.3.0...v0.4.0)

### 🚀 Enhancements

- **rules:** Add lint/closing-void-tag rule ([c096216](https://github.com/Saoutax/wikitidy/commit/c096216))
- **rules:** Add hygiene/duplicate-template-arg rule ([6fe1aae](https://github.com/Saoutax/wikitidy/commit/6fe1aae))
- **rules:** Add style/max-blank-lines rule ([2c5aecd](https://github.com/Saoutax/wikitidy/commit/2c5aecd))

### 🩹 Fixes

- **ci:** Resume release uploads after npm publish ([#7](https://github.com/Saoutax/wikitidy/pull/7))
- **rules:** Preserve formatting boundaries and speed up whitespace cleanup ([fd0bd6c](https://github.com/Saoutax/wikitidy/commit/fd0bd6c))
- Harden protected boundaries in tidyAst and top-level rules ([50d6773](https://github.com/Saoutax/wikitidy/commit/50d6773))

### 📖 Documentation

- Add an interactive wikitext playground ([#9](https://github.com/Saoutax/wikitidy/pull/9))
- **playground:** Unify rule labels to English rule names ([3c18181](https://github.com/Saoutax/wikitidy/commit/3c18181))
- **playground:** Support rule options and API snippet export ([8492032](https://github.com/Saoutax/wikitidy/commit/8492032))

### 🏡 Chore

- Migrate oxlint and oxfmt configs to TypeScript ([807009b](https://github.com/Saoutax/wikitidy/commit/807009b))
- **release:** Migrate from release-please to bumpp and changelogen ([89285d4](https://github.com/Saoutax/wikitidy/commit/89285d4))

## [0.3.0](https://github.com/Saoutax/wikitidy/compare/v0.2.1...v0.3.0) (2026-12-10)


### Features

* **rules:** add hygiene/duplicate-image-option rule ([beb8ae3](https://github.com/Saoutax/wikitidy/commit/beb8ae37a86e8b879b58a73ae1d1700246f839ec))
* **rules:** add hygiene/redundant-heading-bold rule ([993164a](https://github.com/Saoutax/wikitidy/commit/993164aea6fc2e2cf7bbea20cba41c6b873807e8))
* **rules:** add hygiene/redundant-template-prefix rule ([bda4eb5](https://github.com/Saoutax/wikitidy/commit/bda4eb55dc3f80c478041003ee43a04428c576ec))
* **rules:** add lint/invalid-self-closing-tag rule ([d2b5bf4](https://github.com/Saoutax/wikitidy/commit/d2b5bf4337e7c97edeaf0942f86ac3af02a702a9))
* **rules:** add style/behavior-switch rule ([39fec7d](https://github.com/Saoutax/wikitidy/commit/39fec7d3e8f606c4900b3324a55ed9cb130cd567))
* **rules:** add style/redirect-syntax rule ([ca782f8](https://github.com/Saoutax/wikitidy/commit/ca782f8b0c57607fd06f05e698ef5db6d2f946e1))
* **rules:** add style/template-layout rule ([d726ae1](https://github.com/Saoutax/wikitidy/commit/d726ae188aa940670da5870e2fb70764b23c9eaf))
* **rules:** add style/template-name rule ([ab8e44d](https://github.com/Saoutax/wikitidy/commit/ab8e44deef9178a4c90dd8d4d82669d6fd8cdbb0))


### Bug Fixes

* **core:** reject oversize array rule configs, ignore no-op patches, and avoid redundant serialization ([f370774](https://github.com/Saoutax/wikitidy/commit/f37077476427bee6eb0b538a7be9093301924c87))
* **rules:** respect per-AST configs, guard blank lines and unnormalized ASTs, and reuse shared utils ([3ac238f](https://github.com/Saoutax/wikitidy/commit/3ac238f72b3a75b4d901ccd9f42fa72c4ca4219a))


### Performance Improvements

* **core:** pre-compile tidier plans and optimize patch/span filtering ([7691da9](https://github.com/Saoutax/wikitidy/commit/7691da922e93b53223f92e12644a30c62c467802))


### Code Refactoring

* **rules:** reuse shared utils, optimize traversals, and fix cross-rule order conflicts ([1893716](https://github.com/Saoutax/wikitidy/commit/1893716862232451958a8fbea3dc6386a07024ad))
* **utils:** extract shared AST config, attr, and template helpers and prune dead code ([28478b3](https://github.com/Saoutax/wikitidy/commit/28478b3f789e4bcad6d476b567362cd3484e01b1))
* **utils:** extract shared option validators, AST newline checks, and logical-line pruning ([bea2605](https://github.com/Saoutax/wikitidy/commit/bea2605fcc0b2f1bf3f28210c37734ac9eae01f4))

## [0.2.1](https://github.com/Saoutax/wikitidy/compare/v0.2.0...v0.2.1) (2026-12-09)


### Bug Fixes

* **core:** skip protected extension tags across lint-fix and AST rules ([78030fd](https://github.com/Saoutax/wikitidy/commit/78030fdecfbf49ec9c67c1ac47a38bfb34fbcd90))
* **rules:** protect exposed non-text nodes at line start in category rules ([fd87b08](https://github.com/Saoutax/wikitidy/commit/fd87b0828970a0fb5f63979e9e195da25a6e17e7))


### Performance Improvements

* **rules:** optimize trailing-whitespace offset collection via root.json() ([049aeef](https://github.com/Saoutax/wikitidy/commit/049aeefe7eb95d74437f1cb3be9dcc5603309c46))


### Code Refactoring

* **core:** make TidyResult readonly and unify rule JSDoc metadata ([64a7d34](https://github.com/Saoutax/wikitidy/commit/64a7d34abb8bb4d42bd7f48abfbe52a3ac4fd053))

## [0.2.0](https://github.com/Saoutax/wikitidy/compare/v0.1.1...v0.2.0) (2026-12-08)


### Features

* **rules:** add hygiene/duplicate-category rule ([dccd90b](https://github.com/Saoutax/wikitidy/commit/dccd90b20c90e3eb523792418547378f1536e54b))
* **rules:** add style/trailing-categories rule ([33b55c3](https://github.com/Saoutax/wikitidy/commit/33b55c30e85421fb5a5a5b7e60c1e72375a95779))
* **rules:** add style/void-tag-style rule ([48db747](https://github.com/Saoutax/wikitidy/commit/48db747f69e8c6cc57382264921caa60f962f46a))


### Bug Fixes

* **rules:** resolve multi-rule ordering, boundary, and patch conflicts ([659f2ef](https://github.com/Saoutax/wikitidy/commit/659f2efbffe849c29ee5e975e890518618bbd7b3))

## [0.1.1](https://github.com/Saoutax/wikitidy/compare/v0.1.0...v0.1.1) (2026-12-07)


### Bug Fixes

* resolve semantic safety bugs, harden core validation, and refine docs ([f8091dc](https://github.com/Saoutax/wikitidy/commit/f8091dc420140b2b75bcb13eff54beaeb4986a5e))
