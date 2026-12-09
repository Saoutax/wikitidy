# Changelog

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
