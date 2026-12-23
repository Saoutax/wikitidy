# 配置指南

`wikitidy` 的配置体系参考了现代 Linter 的分类与覆盖模型：通过 `categories` 控制大类开关，通过 `allowUnsafe` 控制语义边界，再通过 `rules` 对单条规则进行精细化覆盖。

所有入口函数（`tidy`、`createTidier`、`tidyAst`）均接受可选的 `TidyOptions` 对象：

```ts
import type { Config } from 'wikiparser-node';

export interface TidyOptions {
    readonly parserConfig?: Config;
    readonly categories?: Partial<Record<'style' | 'lint' | 'hygiene', 'on' | 'off'>>;
    readonly allowUnsafe?: boolean;
    readonly rules?: RulesConfig<RuleOptionsMap>;
}
```

## 站点配置（`parserConfig`）

传入已解析的 `wikiparser-node` 站点配置（例如 `Parser.getConfig()` 的返回值），以启用依赖站点配置的规则：

- **`tidy()`**：整个调用过程均使用传入的 `parserConfig`。
- **`tidyAst()`**：请传入解析该 AST 时使用的同一份配置。
- **`createTidier()`**：返回的 `tidy()` 与 `tidyAst()` 方法共用这份配置。

```ts
import Parser from 'wikiparser-node';
import { tidy } from 'wikitidy';

const result = tidy('[https://example.com   示例]', {
    parserConfig: Parser.getConfig(),
});
// result.code === '[https://example.com 示例]'
```

> [!NOTE]
> 省略 `parserConfig` 时，`tidy()` 仍按解析器当前配置解析文本，`tidyAst()` 仍处理传入的 AST；仅跳过依赖站点配置的改写（例如整理外链空格），并在 `result.warnings` 中列出受影响的规则，其余适用的改写照常执行。

---

## 分类开关（`categories`）

`wikitidy` 将所有规则划分为三个意图明确的分类。零配置调用 `tidy(wikitext)` 等价于仅开启 `style`：

| 分类      | 默认状态 | 定位说明                                               |
| --------- | -------- | ------------------------------------------------------ |
| `style`   | `'on'`   | 纯空白、换行与排版整理，不改变语法节点结构             |
| `lint`    | `'off'`  | 明确的语法错误修复（跳过存在歧义、需要人工判断的写法） |
| `hygiene` | `'off'`  | 通用冗余语法化简与去重（如冗余链接管道符）             |

示例：开启所有安全分类：

```ts
import { tidy } from 'wikitidy';

const result = tidy(wikitext, {
    categories: {
        style: 'on', // 默认即为 'on'，可省略
        lint: 'on',
        hygiene: 'on',
    },
});
```

示例：关闭默认开启的 `style` 分类，仅运行 `lint` 修复：

```ts
const result = tidy(wikitext, {
    categories: {
        style: 'off',
        lint: 'on',
    },
});
```

---

## 安全级别（`allowUnsafe`）

每条规则在定义时都会声明安全性级别（`safety`）：

- **`'safe'`**：保证不改变 wikitext 渲染语义，不依赖站点特定假设。
- **`'unsafe'`**：可能影响边缘渲染语义或依赖启发式边界的规则。

默认情况下 `allowUnsafe` 为 `false`。即使某个分类设置为 `'on'`，该分类下的 `unsafe` 规则也不会被自动启用，除非满足以下任一条件：

1. 全局设置 `allowUnsafe: true`；
2. 在 `rules` 中显式将该规则设为 `'on'` 或 `['on', options]`。

```ts
const result = tidy(wikitext, {
    categories: { lint: 'on', hygiene: 'on' },
    allowUnsafe: true,
});
```

> [!NOTE]
> `allowUnsafe: true` 仅会自动启用所属分类已开启且允许随分类默认开启的 `unsafe` 规则；当前内置的所有 `unsafe` 规则均默认关闭，仍需通过 `rules` 显式启用。

---

## 细粒度规则覆盖（`rules`）

`rules` 字段以规则 ID（格式为 `<category>/<name>`）为键，支持三种配置形态：

| 取值              | 含义                                   |
| ----------------- | -------------------------------------- |
| `'on'`            | 强制启用该规则（使用规则默认选项）     |
| `'off'`           | 强制禁用该规则                         |
| `['on', options]` | 强制启用该规则并传入配置对象 `options` |

### 覆盖优先级与解析规则

当一个分类开启时，单条规则自动启用的条件为：

1. 所属分类已设为 `'on'`；
2. 规则安全性为 `'safe'`，或已设置 `allowUnsafe: true`；
3. 该规则在规则文档中标明「所属分类启用时默认开启：是」。

随后应用 `rules` 覆盖表：

- **`'on'` 或 `['on', options]`**：无视所属分类开关、`allowUnsafe` 与分类默认策略，**强制启用**该规则。
- **`'off'`**：无论所属分类是否开启，**始终禁用**该规则。

### 示例：不开启整个分类，仅启用单条规则

```ts
import { tidy } from 'wikitidy';

const result = tidy('[[帮助|帮助]]', {
    // 关闭默认的 style 格式化，仅运行单条 hygiene 规则
    categories: { style: 'off' },
    rules: {
        'hygiene/redundant-link-pipe': 'on',
    },
});
```

### 示例：为规则传递自定义选项

```ts
import { tidy } from 'wikitidy';

const result = tidy('== 标题 ==', {
    rules: {
        'style/heading-space': ['on', { spacing: 'never' }],
    },
});
// result.code === '==标题=='
```

---

## 配置校验与快速失败

`wikitidy` 不会静默忽略错误配置。以下情况会在调用 `tidy`、`createTidier` 或 `tidyAst` 时立即抛出 `RangeError`（或由规则内部参数校验抛出 `TypeError`）：

- `categories` 中包含未知分类键或 `'on'` / `'off'` 以外的值；
- `allowUnsafe` 不是布尔值或 `undefined`；
- `rules` 中包含未注册的规则 ID（抛出 `RangeError: Unknown rule: <id>`）；
- `rules[id]` 不是 `'on'`、`'off'` 或以 `'on'` 开头的 `[ 'on', object ]` 元组；
- 规则选项字段不合法（例如 `style/heading-space` 的 `spacing` 不是 `'always'` 或 `'never'`）。

---

## 常见配置预设参考

### 1. 零配置：纯格式化（默认）

```ts
tidy(wikitext);
```

### 2. 全量安全整理（推荐用于常规维基文本清理）

```ts
tidy(wikitext, {
    categories: {
        lint: 'on',
        hygiene: 'on',
    },
});
```

### 3. 紧凑标题风格 + 安全整理

```ts
tidy(wikitext, {
    categories: {
        lint: 'on',
        hygiene: 'on',
    },
    rules: {
        'style/heading-space': ['on', { spacing: 'never' }],
    },
});
```
