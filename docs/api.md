# API 参考

`wikitidy` 的全部公开函数与 TypeScript 类型均从包入口 `wikitidy` 导出。

## 函数

### `tidy(wikitext, options?)`

使用内置规则对纯文本 `wikitext` 执行完整整理。

```ts
function tidy(wikitext: string, options?: TidyOptions): TidyResult;
```

- **参数**：
    - `wikitext: string` — 原始 MediaWiki wikitext 字符串。
    - `options?: TidyOptions` — 可选配置对象，详见 [配置指南](configuration.md)。
- **返回值**：`TidyResult`。

```ts
import { tidy } from 'wikitidy';

const res = tidy('==标题==\n[[示例|示例]]', {
    categories: { hygiene: 'on' },
});
```

---

### `createTidier(options?)`

预先解析并校验一次 `options`，返回一个可复用的 `Tidier` 实例。适合在循环或批处理中对多篇文档应用同一套配置。

```ts
function createTidier(options?: TidyOptions): Tidier;
```

- **参数**：
    - `options?: TidyOptions` — 可选配置对象。若配置非法，会在调用 `createTidier` 时立即抛出异常。
- **返回值**：`Tidier` 对象，包含 `tidy(wikitext: string): TidyResult` 与 `tidyAst(root: Token): TidyResult` 两个方法。

```ts
import Parser from 'wikiparser-node';
import { createTidier } from 'wikitidy';

const tidier = createTidier({
    categories: { lint: 'on', hygiene: 'on' },
});

const r1 = tidier.tidy('==一==');
const r2 = tidier.tidyAst(Parser.parse('==二=='));
```

---

### `tidyAst(root, options?)`

原地整理已解析的 AST 根节点 `root`（`Token`）。

```ts
function tidyAst(root: Token, options?: TidyOptions): TidyResult;
```

- **参数**：
    - `root: Token` — 由 `wikiparser-node` 的 `Parser.parse()` 返回的 AST 根节点。**注意：该函数会直接原地修改 `root` 的子节点。**
    - `options?: TidyOptions` — 可选配置对象。
- **返回值**：`TidyResult`。

> [!WARNING]
> `tidyAst()` 仅支持基于 AST 的整理规则。如果配置中启用了依赖原始文本的规则（例如开启了 `categories: { lint: 'on' }`），这些规则会被跳过，并在 `result.warnings` 中返回一条提示信息：
>
> `tidyAst() skipped the lint-fix phase; use tidy() or disable: lint/self-closing-end-tag`

---

## 返回结果与核心类型

### `TidyResult`

```ts
export interface TidyResult {
    /** 处理后的 wikitext 文本。 */
    code: string;
    /** 输出 `code` 是否与输入存在差异。 */
    changed: boolean;
    /** 实际修改了文档的规则 ID 列表，按实际执行顺序排列。 */
    appliedRules: string[];
    /** 非致命的可读提示信息（如 `tidyAst` 跳过不适用规则或跳过冲突补丁时的说明）。 */
    warnings: string[];
}
```

### `Tidier`

```ts
export interface Tidier {
    /** 对纯文本 wikitext 执行完整整理。 */
    tidy(wikitext: string): TidyResult;
    /** 对已解析的 AST 根节点原地执行 AST 整理。 */
    tidyAst(root: Token): TidyResult;
}
```

### `Token`

`wikiparser-node` 使用 CommonJS `export =` 导出，无法直接作为具名类型再导出 `Token` 类，因此 `wikitidy` 通过解析器实例推导并导出 `Token` 类型：

```ts
export type Token = ReturnType<Parser['parse']>;
```

---

## 全部导出类型清单

除上述 `tidy`、`createTidier`、`tidyAst` 与 `TidyResult`、`Tidier`、`Token` 外，`wikitidy` 还导出以下 TypeScript 类型以便外部精确约束配置：

- `TidyOptions` — 顶层配置类型（已绑定内置 `RuleOptionsMap`）。
- `RuleCategory` — `'style' | 'lint' | 'hygiene'`
- `RuleSafety` — `'safe' | 'unsafe'`
- `RulePhase` — 规则执行阶段类型（`'lint-fix' | 'ast-fix' | 'ast-format'`）
- `RuleSwitch` — `'on' | 'off'`
- `RuleConfig<TOptions>` — `RuleSwitch | readonly ['on', TOptions]`
- `RuleOptions` — `Readonly<Record<string, unknown>>`
- `RulesConfig<TRules>` — 按规则 ID 映射的配置覆盖表类型
- `RuleOptionsMap` — 所有内置规则 ID 与其对应选项类型的映射表
- `BlankLineCount`、`HeadingBlankLinesOptions` — `style/heading-blank-lines` 规则选项类型
- `HeadingSpaceOptions`、`HeadingSpaceSpacing` — `style/heading-space` 规则选项类型
- `ListMarkerSpaceOptions` — `style/list-marker-space` 规则选项类型
