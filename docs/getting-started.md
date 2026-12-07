# 入门指南

本指南介绍如何在项目中安装、配置并使用 `wikitidy`，以及它如何与 `wikiparser-node` 协作。

## 安装与环境要求

- **Node.js**：`^22.13.0 || >=24.11.0`
- **包管理器**：推荐使用 `pnpm`
- **对等依赖**：`wikiparser-node`（`^2.2.1`，现代包管理器通常会自动安装）

```sh
pnpm add wikitidy
```

`wikitidy` 仅提供 ESM 导出（`"type": "module"`），无任何运行时 `dependencies`，所有规则与核心引擎均为纯同步执行。

---

## 与 `wikiparser-node` 站点配置配合

`wikitidy` 严格保持**站点无关**：它不会修改全局 `Parser.config`，也不会在内部硬编码特定维基百科或第三方 MediaWiki 站点的命名空间别名与魔术字。

在调用 `tidy()` 前，请由调用方按常规方式配置 `wikiparser-node`：

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

// 由调用方决定目标站点的解析配置（例如加载中文维基百科或自定义站点配置）
Parser.config = 'zhwiki';

const result = tidy('[[页面|页面]] 与 [[Category:分类|Category:分类]]', {
    categories: { hygiene: 'on' },
});

console.log(result.code);
// [[页面]] 与 [[Category:分类|Category:分类]]
```

> [!NOTE]
> 上例中，`Parser.config` 正确识别 `Category:` 为分类命名空间节点而非普通内部链接，因此 `hygiene/redundant-link-pipe` 会自动跳过分类链接。如果你处理的是特定语种或自建 MediaWiki 站点，确保提前设置好对应的 `Parser.config` 可以让规则准确区分命名空间与特殊语法。

---

## API 选型：`tidy` vs `createTidier` vs `tidyAst`

| 场景                        | 推荐 API                  | 说明                                                        |
| --------------------------- | ------------------------- | ----------------------------------------------------------- |
| 单次整理 wikitext 文本      | `tidy(wikitext, options)` | 每次调用解析一次 `options` 并运行所有已启用规则             |
| 批量处理多个 wikitext 文档  | `createTidier(options)`   | 仅解析一次 `options`，返回可复用的 `{ tidy, tidyAst }` 实例 |
| 已有外部解析好的 AST 根节点 | `tidyAst(root, options)`  | 直接原地修改传入的 `Token` 根节点，避免重复解析             |

### `tidyAst` 原地整理示例

当调用方自身已经持有 `Parser.parse()` 产出的 `Token`（例如在自定义脚本或插件管线中复用 AST）时，可以直接使用 `tidyAst()`：

```ts
import Parser from 'wikiparser-node';
import { tidyAst } from 'wikitidy';

const root = Parser.parse('==标题==\n[[示例|示例]]');

const result = tidyAst(root, {
    categories: { hygiene: 'on' },
});

console.log(result.code);
// == 标题 ==
// [[示例]]

// 原 AST 节点已被原地更新
console.log(root.toString() === result.code); // true
```

> [!IMPORTANT]
> `tidyAst()` 仅执行基于 AST 的规则。如果配置中启用了依赖原始文本的规则（例如开启了 `categories: { lint: 'on' }`），这些规则会被跳过并在 `result.warnings` 中给出提示。如需完整运行所有规则，请使用 `tidy()`。

---

## 安全边界与幂等性

- **受保护上下文**：规则不会破坏 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 以及 HTML 注释 `<!-- ... -->` 的内部内容，也不会意外引入或删除会触发 `<pre>` 块的行首空格。
- **严格幂等性**：对任意合法输出再次运行相同配置的 `tidy()`，都会得到 `changed: false` 且 `appliedRules: []`。
- **快速失败**：传入未知规则 ID、非法开关取值或非法规则参数时，会直接抛出 `RangeError` 或 `TypeError`，不会静默忽略错误。
