# AGENTS.md

## 1. 语言约定

- 对话、代码注释及 JSDoc 统一使用**简体中文**。
- 对外用户文档（`README.md` / `README.zh-CN.md` 与 `docs/`）采用**中英双语**同步维护，默认展示英文：英文主文档位于根目录 `README.md` 与 `docs/`，简体中文文档位于 `README.zh-CN.md` 与 `docs/zh/`。
- 代码符号、规则 ID（`<category>/<name>`）与配置键名使用**英文**。

## 2. 架构红线

`wikitidy` 是基于 `wikiparser-node` 的**站点无关 MediaWiki wikitext 整理库**，执行三阶段流水线：`lint-fix`（按 `root.lint()` 偏移量收集并单遍应用合法文本补丁，随后重解析 AST）→ `ast-fix`（原地结构修复）→ `ast-format`（原地空白与格式整理）。`tidyAst` 仅执行后两个 AST 阶段。

### 规则分类与安全分级

- **分类（`category`）**：`style`（仅调空白/换行/布局，不改语法节点）、`lint`（明确语法错误修复）、`hygiene`（通用冗余化简与去重）。
- **安全与默认策略（`safety`）**：
    - 零配置默认仅开启安全且非主观的 `style` 规则；`lint`、`hygiene`、偏主观的排版规则（`defaultEnabled: false`）及 `unsafe` 规则均默认关闭，须显式开启。
    - `safe` 规则不得改变 wikitext 渲染语义；`lint-fix` 阶段**仅允许采纳上游 `LintError.fix`**，严禁盲用 `LintError.suggestions`。
    - 可能影响语义或依赖启发式边界的规则须标记为 `unsafe`。
    - 所有 `safe` 规则必须**单遍幂等**（连续执行两次 `tidy` 结果完全一致）；个别显式开启的收敛型 `unsafe` 规则（如 `lint/unescaped-query-equal`）须保证有界收敛且在文档与测试中明确披露。

### 硬性边界

- **严格站点无关**：绝不修改全局 `Parser.config`，仅通过 `Parser.parse()` 读取调用方配置；禁止硬编码特定站点的魔术字、命名空间 ID 或模板语义假设。
- **纯同步与快速失败**：公开 API（`tidy`、`createTidier`、`tidyAst`）及执行管道必须**纯同步**，禁止 `async` / `Promise`。规则抛错须直接上抛，不得吞错；仅在 `lint-fix` 阶段跳过越界或重叠的 `TextPatch` 并写入 `warnings`。
- **纯库与依赖边界**：保持 `sideEffects: false`，不得引入 CLI、网络、文件 IO 或全局可变状态。`wikiparser-node` 须声明于 `peerDependencies`（本地开发放 `devDependencies`），保持零运行时 `dependencies`；Vite 构建须将其标记为 `external`，严禁打入 `dist/`。

## 3. 开发与 `wikiparser-node` 规范

- **工具与导入**：仅使用 `pnpm`（禁用 `npm` / `yarn`）；内部相对导入须带 `.js` 扩展名，纯类型导入须使用 `import type`；禁止手动编辑 `dist/`。
- **规则落位与测试**：内置规则按三分类置于 `src/rules/<category>/`；规则测试统一复用 `tests/helpers/rule-tester.ts`。
- **规则命名约定**：
    - 规则 ID（`<category>/<name>`，`kebab-case`）、文件名与导出符号（`camelCase`）须严格一致。
    - `lint`/`hygiene` 须描述问题或冗余本身并体现适用限定（禁止动作导向或照搬歧义上游名）；`style` 描述目标格式位置或空白形态。
    - 术语统一用 `heading`、`extlink`、`self-closing`，易与外链混淆时用 `wikilink`；特定位置空格用 `-space`，泛指空白清理用 `-whitespace`。
- **`wikiparser-node` 专项约束**：
    - 编写或修改规则前，必须先查阅 `node_modules/wikiparser-node` 的真实类型定义，严禁猜测 Token 属性、方法签名或 `LintError` 规则名。
    - `wikiparser-node` 使用 `export =` 导出，`Token` 类型须通过 `ReturnType<Parser['parse']>` 推导（见 `src/core/types.ts`），勿直接具名再导出 `Token` 类。
    - `TextPatch.range` 为基于 `source` UTF-16 下标的半开区间 `[start, end)`。
    - 除输入归一化阶段对不可见控制字符（`\0`、`\x7F`）与换行符（`\r` → `\n`）做渲染等价处理外，严禁破坏 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 及 HTML 注释内容（全流水线含 `lint-fix` 与 AST 阶段统一跳过）；不得意外增删会触发 `<pre>` 的行首空格，移走或改写逻辑行首（含仅前置 HTML 注释）节点时亦不得意外露出触发 MediaWiki 行首块级语法（`*`、`#`、`;`、`:`、`=`、`----`、`{|`）的文本或可能改变行首语义的非文本节点。

## 4. 修改纪律与交付门禁

- **最小改动**：仅修改与当前任务直接相关的代码与测试，不顺手重构无关模块，保留无关注释与文档。
- **新增或修改规则**：
    - 通过 `defineRule` 定义，JSDoc 须说明用途、参数与安全边界，并在 `src/rules/index.ts` 完成注册与选项类型导出；同阶段规则存在先后依赖时须通过 `meta.order` 显式声明权重（默认 `0`，越小越先执行），避免依赖规则 ID 字典序。
    - 单元测试须覆盖正常触发、不应触发的边界情况（含受保护上下文）与幂等性；涉及块级重排、跨行空行或共享语法区间的规则，还须在 `tests/fixtures/pipeline.test.ts` 补充多规则组合回归测试，同时校验二次执行后 `changed === false` 与 `appliedRules` 为空。
- **同步更新文档**：新增/修改规则、变更公开 API 或调整配置与行为后，须同步更新中英文 `README.md` / `README.zh-CN.md` 与 `docs/`（英文）及 `docs/zh/`（中文）下的对应文档及使用示例，并运行 `pnpm docs:gen` 同步双语规则文档前置元数据与总览表（可通过 `pnpm docs:check` 校验）。面向用户的文档（`README*` 与 `docs/`）应聚焦可见行为、适用边界、配置与示例，不得写入内部实现细节（如上游解析器内部规则名、`LintError.fix`/`suggestions`、内部 AST/Token 方法或流水线实现机制）以及开发/对话中的决策记录。
    - 文档站基于 VitePress 构建：新增指南类文档页须同步维护中英双语版本并纳入 `docs/.vitepress/sidebar.ts`（规则页由侧边栏自动扫描生成）。
- **全量门禁**：宣称完成或提交前须依次通过以下检查，不得跳过或放宽断言（格式不符可先运行 `pnpm fmt`）：

```sh
pnpm docs:check
pnpm fmt:check
pnpm lint
pnpm test
pnpm build
pnpm docs:build
```

## 5. Git 工作流

- **显式触发**：仅在用户明确要求时执行 `git commit`（且须先通过第 4 节门禁）；**未经用户明确要求，严禁 `git push`**。
- **安全暂存**：提交前先检查 `git status`，仅暂存本次任务涉及的文件；若工作区存在无关未提交改动，禁止使用 `git add -A` 或 `git add .`。
- **Commit Message**：使用英文 Conventional Commits（`scope` 按改动选用如 `core`、`rules`、`utils`、`tests`、`deps`，无合适范围可省略）。
- **禁止破坏性操作**：严禁 `--no-verify` 跳过钩子检查，严禁 `reset --hard`、`push --force` 等破坏性历史改写。
