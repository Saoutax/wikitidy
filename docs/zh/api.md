# API 参考

`wikitidy` 的全部公开函数与 TypeScript 类型均从包入口 `wikitidy` 导出。

## 函数

### `tidy(wikitext, options?)`

使用内置规则对纯文本 `wikitext` 执行完整整理，`options` 详见 [配置指南](configuration.md)。

```ts
function tidy(wikitext: string, options?: TidyOptions): TidyResult;
```

```ts
import { tidy } from 'wikitidy';

const res = tidy('==标题==\n[[示例|示例]]', {
    categories: { hygiene: 'on' },
});
```

---

### `createTidier(options?)`

预解析并校验一次 `options`（非法配置会立即抛出异常），返回可复用的 `Tidier` 实例，适合批量处理多篇文档。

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

const r1 = tidier.tidy('==一==');
const r2 = tidier.tidyAst(Parser.parse('==二==', false, undefined, parserConfig));
```

---

### `tidyAst(root, options?)`

原地整理已解析的 AST 根节点 `root`（直接修改 `root` 的子节点）。

传入受保护节点（如 HTML 注释、`<poem>` 等）或其子节点时不做修改；需要整体替换传入节点本身的规则也会跳过该节点（请传入其父节点）；页面级分类规则仅在传入整篇文档根节点时生效。

要启用依赖站点配置的改写，请传入解析该文档时使用的同一份 [`parserConfig`](configuration.md#站点配置-parserconfig)；省略时会跳过相关改写，并在 `result.warnings` 中列出受影响的规则。

```ts
function tidyAst(root: Token, options?: TidyOptions): TidyResult;
```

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
    readonly code: string;
    /** 输出 `code` 是否与输入存在差异。 */
    readonly changed: boolean;
    /** 实际修改了文档的规则 ID 列表，按实际执行顺序排列。 */
    readonly appliedRules: readonly string[];
    /** 非致命的可读提示信息（如 `tidyAst` 跳过不适用规则或跳过冲突补丁时的说明）。 */
    readonly warnings: readonly string[];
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

表示 `wikiparser-node` 解析产出的 AST 节点类型，由 `Parser.parse()` 返回值推导得出：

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
- `MaxBlankLinesOptions` — `style/max-blank-lines` 规则选项类型
- `TemplateKeyWidthMode`、`TemplateLayoutOptions`、`TemplateLayoutStyle`、`TemplateMatcher` — `style/template-layout` 规则选项类型（`TemplateMatcher` 同时用于 `style/template-name`）
- `TemplateNameFirstLetter`、`TemplateNameOptions`、`TemplateNameSeparator` — `style/template-name` 规则选项类型
- `CategoryStyle`、`TrailingCategoriesOptions` — `style/trailing-categories` 规则选项类型
- `VoidTagStyle`、`VoidTagStyleOptions` — `style/void-tag-style` 规则选项类型
