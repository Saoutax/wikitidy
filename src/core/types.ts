import type Parser from 'wikiparser-node';
import type { Config, LintError } from 'wikiparser-node';

/**
 * `wikiparser-node` 通过 `export =` 导出，无法直接作为具名类型再导出 `Token` 类，
 * 因此通过解析器实例的返回值类型推导 AST 节点类型。
 */
export type Token = ReturnType<Parser['parse']>;

/** 规则的广义意图分类，对应 style / lint / hygiene 三类模型。 */
export type RuleCategory = 'style' | 'lint' | 'hygiene';

/** 规则安全性级别：`safe` 保证不改变语义；`unsafe` 需显式启用。 */
export type RuleSafety = 'safe' | 'unsafe';

/** 规则执行阶段，同时决定引擎三阶段流水线的调度顺序。 */
export type RulePhase = 'lint-fix' | 'ast-fix' | 'ast-format';

/** 单条规则的运行时配置载荷；各规则内部需自行校验并收窄具体字段。 */
export type RuleOptions = Readonly<Record<string, unknown>>;

/** 规则基础开关取值。 */
export type RuleSwitch = 'on' | 'off';

/** 单条规则的配置项格式：有选项规则支持 `"on" | "off" | ["on", options]`，无选项规则（`never`）仅允许 `"on" | "off"`。 */
export type RuleConfig<TOptions extends object = RuleOptions> = [TOptions] extends [never]
    ? RuleSwitch
    : RuleSwitch | readonly ['on', TOptions];

/** 按规则 ID 映射的配置覆盖表。 */
export type RulesConfig<TRules extends Record<string, object> = Record<string, RuleOptions>> = {
    readonly [K in keyof TRules]?: RuleConfig<TRules[K]>;
};

/** `tidy` / `tidyAst` / `createTidier` 的顶层配置选项。 */
export interface TidyOptions<TRules extends Record<string, object> = Record<string, RuleOptions>> {
    /** 已解析的站点配置。整理已有 AST 时须与创建该 AST 的配置一致。 */
    readonly parserConfig?: Config;
    /** 分类开关；未指定的分类回退到默认策略。 */
    readonly categories?: Partial<Record<RuleCategory, RuleSwitch>>;
    /** 是否允许启用所属分类已开启的 `unsafe` 规则。 */
    readonly allowUnsafe?: boolean;
    /** 按规则 ID 指定的细粒度覆盖配置。 */
    readonly rules?: RulesConfig<TRules>;
}

/** 每条规则声明的站点无关元数据。 */
export interface RuleMeta<TId extends string = string> {
    /** 规则唯一标识，格式为 `<category>/<name>`。 */
    readonly id: TId;
    readonly category: RuleCategory;
    readonly safety: RuleSafety;
    readonly phase: RulePhase;
    /** 同阶段内的执行顺序权重（默认 `0`，数值越小越先执行；同权重按 `id` 字典序排列）。 */
    readonly order?: number;
    /** 所属分类启用时，该规则是否默认开启。 */
    readonly defaultEnabled: boolean;
}

/** 以半开源码区间 `[start, end)` 表示的单次文本替换补丁。 */
export interface TextPatch {
    /** 半开区间 `[start, end)`，基于 `source` 的 UTF-16 下标。 */
    readonly range: readonly [number, number];
    /** 替换后的文本内容。 */
    readonly text: string;
}

/** 传给 `lint-fix` 阶段规则的执行上下文。 */
export interface LintFixContext {
    /** 归一化后、与 `errors` 偏移量对齐的 wikitext 源码。 */
    readonly source: string;
    /** 由 `source` 解析出的根节点，可用于按 AST 上下文过滤诊断。 */
    readonly root: Token;
    /** 上游 `root.lint()` 产出的诊断列表。 */
    readonly errors: readonly LintError[];
    /** 当前规则解析后的配置选项。 */
    readonly options: RuleOptions;
    /** 若规则声明了 `parseOptions`，由配置解析阶段预解析并校验的选项结果。 */
    readonly parsedOptions?: unknown;
}

/** 传给 AST 阶段规则的执行上下文。 */
export interface AstRuleContext {
    /** 需要原地修改的 AST 根节点。 */
    readonly root: Token;
    /** 获取显式站点配置。缺失时记录提示，规则须跳过依赖配置的改写。 */
    readonly getParserConfig: () => Config | undefined;
    /** 当前规则解析后的配置选项。 */
    readonly options: RuleOptions;
    /** 若规则声明了 `parseOptions`，由配置解析阶段预解析并校验的选项结果。 */
    readonly parsedOptions?: unknown;
    /**
     * 本次 AST 阶段运行内局部共享的文末元数据节点集合（如分类与显式配置的跨语言链接），
     * 供块重排与空行整理规则协作，避免对同一缝隙来回改写。
     */
    readonly trailingMetadataNodes?: Set<Token>;
}

/** 将上游 `LintError.fix` 转换为文本补丁的 `lint-fix` 规则。 */
export interface LintFixRule<TId extends string = string> {
    readonly meta: RuleMeta<TId> & { readonly phase: 'lint-fix' };
    /** 可选的规则选项预解析与校验钩子，在配置解析阶段即执行。 */
    parseOptions?(options: RuleOptions): unknown;
    fix(context: LintFixContext): TextPatch[];
}

/** 原地修改 AST 节点的 `ast-fix` 或 `ast-format` 规则。 */
export interface AstRule<TId extends string = string> {
    readonly meta: RuleMeta<TId> & { readonly phase: 'ast-fix' | 'ast-format' };
    /** 可选的规则选项预解析与校验钩子，在配置解析阶段即执行。 */
    parseOptions?(options: RuleOptions): unknown;
    /** 原地执行 AST 改写，返回是否实际修改了 AST。 */
    run(context: AstRuleContext): boolean;
}

/** 统一规则联合类型。 */
export type Rule = LintFixRule | AstRule;

/** 经配置解析后选中的规则及其运行时选项。 */
export interface EnabledRule {
    readonly rule: Rule;
    readonly options: RuleOptions;
    readonly parsedOptions?: unknown;
}

/** `lint-fix` 阶段已启用规则条目。 */
export interface LintFixEntry extends EnabledRule {
    readonly rule: LintFixRule;
}

/** AST 阶段已启用规则条目。 */
export interface AstEntry extends EnabledRule {
    readonly rule: AstRule;
}

export const isLintFixEntry = (entry: EnabledRule): entry is LintFixEntry =>
    entry.rule.meta.phase === 'lint-fix';

export const isAstEntry = (entry: EnabledRule): entry is AstEntry =>
    entry.rule.meta.phase === 'ast-fix' || entry.rule.meta.phase === 'ast-format';

/** 单次 tidy 执行的返回结果。 */
export interface TidyResult {
    /** 处理后的 wikitext 文本。 */
    readonly code: string;
    /** 输出 `code` 是否与输入存在差异。 */
    readonly changed: boolean;
    /** 实际修改了文档的规则 ID 列表，按执行顺序排列。 */
    readonly appliedRules: readonly string[];
    /** 非致命的可读提示信息（如跳过的冲突补丁、跳过的阶段等）。 */
    readonly warnings: readonly string[];
}

/** 预解析配置后可复用的 tidier 实例。 */
export interface Tidier {
    /** 对纯文本 wikitext 执行完整三阶段整理。 */
    tidy(wikitext: string): TidyResult;
    /** 对已解析的 AST 根节点原地执行 AST 阶段整理。 */
    tidyAst(root: Token): TidyResult;
}
