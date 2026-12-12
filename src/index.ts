import { resolveRules } from './core/config.js';
import {
    compilePlan,
    runTidy,
    runTidyAst,
    runTidyAstWithPlan,
    runTidyWithPlan,
} from './core/engine.js';
import type { TidyOptions as CoreTidyOptions, Tidier, TidyResult, Token } from './core/types.js';
import type { RuleOptionsMap } from './rules/index.js';

/** 面向外部调用方的顶层配置类型，已绑定所有内置规则的 ID 与参数类型。 */
export type TidyOptions = CoreTidyOptions<RuleOptionsMap>;

/**
 * 使用内置规则整理 `wikitext` 文本。
 *
 * 站点相关的 `wikiparser-node` 配置完全由调用方自行管理；本函数仅通过
 * `Parser.parse()` 读取现有 `Parser.config`，不会对其进行任何修改。
 */
export const tidy = (wikitext: string, options?: TidyOptions): TidyResult =>
    runTidy(resolveRules(options), wikitext);

/** 预解析并校验一次配置，返回可复用的 `tidy` / `tidyAst` 实例。 */
export const createTidier = (options?: TidyOptions): Tidier => {
    const plan = compilePlan(resolveRules(options));
    return {
        tidy: (wikitext: string) => runTidyWithPlan(plan, wikitext),
        tidyAst: (root: Token) => runTidyAstWithPlan(plan, root),
    };
};

/**
 * 原地整理已解析的 AST 根节点。
 *
 * 此入口仅执行 AST 阶段规则；已启用的 `lint-fix` 规则因依赖源码偏移量，
 * 会被跳过并通过 `warnings` 报告。
 */
export const tidyAst = (root: Token, options?: TidyOptions): TidyResult =>
    runTidyAst(resolveRules(options), root);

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
