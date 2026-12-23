# wikitidy

[English](README.md) | 简体中文

[![npm version](https://img.shields.io/npm/v/wikitidy)](https://www.npmjs.com/package/wikitidy)
[![npm downloads](https://img.shields.io/npm/dt/wikitidy)](https://www.npmjs.com/package/wikitidy)
[![CI](https://img.shields.io/github/actions/workflow/status/Saoutax/wikitidy/ci.yaml?branch=main&label=CI)](https://github.com/Saoutax/wikitidy/actions/workflows/ci.yaml)
[![Docs](https://img.shields.io/badge/docs-VitePress-2563eb)](https://saoutax.github.io/wikitidy/zh/)
[![License](https://img.shields.io/github/license/Saoutax/wikitidy)](LICENSE)

格式化、安全修复并清理 MediaWiki wikitext。

站点无关、幂等可靠、零配置安全默认，基于 [`wikiparser-node`](https://github.com/bhsd-harry/wikiparser-node) 构建。

> [!WARNING]
> 本项目目前处于早期开发阶段（`0.x`），公开 API、规则 ID、配置项与默认行为在 `1.0.0` 发布前随时可能发生不兼容变更。

## 核心特性

- **站点无关**：不修改全局 `Parser.config`，不硬编码特定维基站点的魔术字、命名空间 ID 或模板假设，完全尊重调用方配置。
- **分层规则体系**：提供格式整理（`style`）、明确语法错误修复（`lint`）与冗余语法清理（`hygiene`）三类规则，可按需组合开启。
- **安全与零配置默认**：零配置下仅启用安全且非主观的 `style` 规则；`lint`、`hygiene`、`unsafe` 及主观规则均需显式开启。
- **幂等且保护上下文**：所有 `safe` 规则均满足单遍幂等（连续执行多次输出完全一致；个别显式开启的 `unsafe` 规则会在多遍执行后收敛至稳定输出）；除解析前对不可见控制字符（`\0`、`\x7F`）与换行符（`\r` → `\n`）做渲染等价归一化外，自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 与 HTML 注释等受保护上下文。
- **纯同步与零运行时依赖**：所有公开 API 均为纯同步调用，`sideEffects: false`，`wikiparser-node` 作为 `peerDependencies` 由调用方统一管理。

## 安装

需要 Node.js `^22.13.0 || >=24.11.0`：

```sh
pnpm add wikitidy
```

`wikiparser-node`（`^2.1.0`）作为 `peerDependencies` 声明，现代包管理器会自动安装；如你的环境关闭了自动安装，可手动补充安装 `wikiparser-node`。

## 快速开始

### 零配置整理

默认启用安全的 `style` 规则（如标题等号内侧空格规范化与行尾空格移除）：

```ts
import { tidy } from 'wikitidy';

const result = tidy('==简介==\n正文内容。');

console.log(result.code);
// == 简介 ==
// 正文内容。

console.log(result.changed); // true
console.log(result.appliedRules); // ['style/heading-space']
console.log(result.warnings); // []
```

### 开启更多分类与规则

通过 `categories` 开启 `lint` 与 `hygiene` 分类，或通过 `rules` 精确覆盖单条规则及参数：

```ts
import { tidy } from 'wikitidy';

const input = [
    '==导语<!--keep-->==',
    '这里有<b>粗体</b/>、[[示例页面|示例页面]]与[[#节|#节]]，以及<nowiki>==保留==</nowiki>。',
].join('\n');

const result = tidy(input, {
    categories: {
        lint: 'on',
        hygiene: 'on',
    },
    rules: {
        'style/heading-space': ['on', { spacing: 'always' }],
    },
});

console.log(result.code);
// == 导语<!--keep--> ==
// 这里有<b>粗体</b>、[[示例页面]]与[[#节|#节]]，以及<nowiki>==保留==</nowiki>。

console.log(result.appliedRules);
// ['lint/self-closing-end-tag', 'hygiene/redundant-link-pipe', 'style/heading-space']
```

### 复用解析后的配置

在批量处理大量页面时，使用 `createTidier()` 预先解析一次配置，避免重复校验与排序开销：

```ts
import { createTidier } from 'wikitidy';

const tidier = createTidier({
    categories: { lint: 'on', hygiene: 'on' },
});

const pages = ['==一==', '==二=='];
const results = pages.map(text => tidier.tidy(text));
```

> [!NOTE]
> 传入 [`parserConfig`](docs/zh/configuration.md#站点配置-parserconfig)（如 `Parser.getConfig()`）可启用依赖站点配置的改写；调用 `tidyAst()` 时请传入解析该文档所用的同一份配置。省略时，`wikitidy` 会跳过相关改写，并在 `result.warnings` 中列出受影响的规则。

## 文档导航

在线文档站：<https://saoutax.github.io/wikitidy/zh/>

前往[在线试用](https://saoutax.github.io/wikitidy/zh/playground)直接体验全部内置规则、自定义规则选项并复制生成的 API 配置，所有处理均在浏览器本地完成。

| 文档                                   | 内容                                                         |
| -------------------------------------- | ------------------------------------------------------------ |
| [入门指南](docs/zh/getting-started.md) | 安装要求、站点配置配合与 API 选型                            |
| [配置指南](docs/zh/configuration.md)   | `categories`、`allowUnsafe`、`rules` 覆盖与配置校验说明      |
| [API 参考](docs/zh/api.md)             | `tidy`、`createTidier`、`tidyAst` 与完整 TypeScript 类型参考 |
| [规则参考](docs/zh/rules/README.md)    | 规则分类模型、安全级别与全部内置规则详情                     |

## 许可证

[GPL-3.0-or-later](LICENSE)
