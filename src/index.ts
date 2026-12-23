import { resolveRules } from './core/config.js';
import { compilePlan, runTidyAstWithPlan, runTidyWithPlan } from './core/engine.js';
import type { TidyOptions as CoreTidyOptions, Tidier, TidyResult, Token } from './core/types.js';
import type { RuleOptionsMap } from './rules/index.js';

/** 面向外部调用方的顶层配置类型，已绑定所有内置规则的 ID 与参数类型。 */
export type TidyOptions = CoreTidyOptions<RuleOptionsMap>;

/** 零配置的内置规则和选项固定，可在各入口间复用执行计划。 */
const defaultPlan = compilePlan(resolveRules());
const planFor = (options: TidyOptions | undefined): ReturnType<typeof compilePlan> =>
    options === undefined ? defaultPlan : compilePlan(resolveRules(options));

/**
 * 使用内置规则整理 `wikitext` 文本。
 *
 * 可通过 `options.parserConfig` 指定站点配置。省略时仍按解析器现有配置解析文本，
 * 但跳过需要显式站点配置的改写，并在 `warnings` 中提示。
 */
export const tidy = (wikitext: string, options?: TidyOptions): TidyResult =>
    runTidyWithPlan(planFor(options), wikitext, options?.parserConfig);

/** 预解析并校验一次配置，返回可复用的 `tidy` / `tidyAst` 实例。 */
export const createTidier = (options?: TidyOptions): Tidier => {
    const plan = planFor(options);
    const parserConfig = options?.parserConfig;
    return {
        tidy: (wikitext: string) => runTidyWithPlan(plan, wikitext, parserConfig),
        tidyAst: (root: Token) => runTidyAstWithPlan(plan, root, parserConfig),
    };
};

/**
 * 原地整理已解析的 AST 根节点。
 *
 * 此入口仅执行 AST 阶段规则；已启用的 `lint-fix` 规则因依赖源码偏移量，
 * 会被跳过并通过 `warnings` 报告。
 * 需要站点配置的规则使用 `options.parserConfig`，其值须与创建 AST 时使用的配置一致。
 */
export const tidyAst = (root: Token, options?: TidyOptions): TidyResult =>
    runTidyAstWithPlan(planFor(options), root, options?.parserConfig);

export type {
    RuleCategory,
    RuleConfig,
    RuleOptions,
    RulePhase,
    RuleSafety,
    RulesConfig,
    RuleSwitch,
    Tidier,
    TidyResult,
    Token,
} from './core/types.js';
export type { RuleOptionsMap } from './rules/index.js';
export type {
    DuplicateTemplateArgMode,
    DuplicateTemplateArgOptions,
} from './rules/hygiene/duplicate-template-arg.js';
export type {
    BlankLineCount,
    HeadingBlankLinesOptions,
} from './rules/style/heading-blank-lines.js';
export type { HeadingSpaceOptions, HeadingSpaceSpacing } from './rules/style/heading-space.js';
export type { ListMarkerSpaceOptions } from './rules/style/list-marker-space.js';
export type { MaxBlankLinesOptions } from './rules/style/max-blank-lines.js';
export type {
    TemplateKeyWidthMode,
    TemplateLayoutOptions,
    TemplateLayoutStyle,
    TemplateMatcher,
} from './rules/style/template-layout.js';
export type {
    TemplateNameFirstLetter,
    TemplateNameOptions,
    TemplateNameSeparator,
} from './rules/style/template-name.js';
export type {
    CategoryStyle,
    TrailingCategoriesOptions,
} from './rules/style/trailing-categories.js';
export type { VoidTagStyle, VoidTagStyleOptions } from './rules/style/void-tag-style.js';
