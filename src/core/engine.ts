import Parser, { type Config } from 'wikiparser-node';
import {
    collectProtectedContentSpans,
    hasProtectedHtmlFallback,
    isProtectedContentNode,
} from '../utils/ast.js';
import { applyPatches, overlapsSortedSpans, type RulePatch, selectPatches } from './patch.js';
import {
    type AstEntry,
    type EnabledRule,
    isAstEntry,
    isLintFixEntry,
    type LintFixEntry,
    type TidyResult,
    type Token,
} from './types.js';

/** 预按执行阶段拆分后的规则执行计划，供 `createTidier()` 复用。 */
export interface CompiledPlan {
    readonly lintFixRules: readonly LintFixEntry[];
    readonly astRules: readonly AstEntry[];
    readonly lintFixIds: readonly string[];
}

/** 将已解析的规则列表按执行阶段拆分为可复用的执行计划。 */
export const compilePlan = (enabled: readonly EnabledRule[]): CompiledPlan => {
    const lintFixRules = enabled.filter(isLintFixEntry);
    const astRules = enabled.filter(isAstEntry);
    return {
        lintFixRules,
        astRules,
        lintFixIds: lintFixRules.map(({ rule }) => rule.meta.id),
    };
};

/**
 * 按顺序执行 AST 阶段规则（原地修改）。
 *
 * 规则抛出的异常不会被吞掉，直接向上层调用方传播。
 */
export const runAstPhase = (
    astRules: readonly AstEntry[],
    root: Token,
    parserConfig?: Config,
): { appliedRules: string[]; warnings: string[] } => {
    const appliedRules: string[] = [];
    const skippedRules = new Set<string>();
    const trailingMetadataNodes = new Set<Token>();
    for (const { rule, options, parsedOptions } of astRules) {
        const getParserConfig = (): Config | undefined => {
            if (parserConfig === undefined) {
                skippedRules.add(rule.meta.id);
            }
            return parserConfig;
        };
        if (rule.run({ root, getParserConfig, options, parsedOptions, trailingMetadataNodes })) {
            appliedRules.push(rule.meta.id);
        }
    }
    const warnings =
        skippedRules.size === 0
            ? []
            : [
                  `Missing parserConfig; skipped site-dependent edits: ${[...skippedRules].join(', ')}`,
              ];
    return { appliedRules, warnings };
};

/**
 * 第一阶段（`lint-fix`）：收集所有已启用 `lint-fix` 规则产出的文本补丁，
 * 过滤越界或重叠冲突后单遍改写源码，并重新解析为 AST 供后续阶段使用。
 */
const runLintFixPhase = (
    lintFixRules: readonly LintFixEntry[],
    root: Token,
    source: string,
    reparse: boolean,
    parserConfig: Config | undefined,
): { root: Token | undefined; code: string; appliedRules: string[]; warnings: string[] } => {
    const rawErrors = root.lint();
    const protectedSpans = rawErrors.length > 0 ? collectProtectedContentSpans(root) : [];
    const errors =
        protectedSpans.length === 0
            ? rawErrors
            : rawErrors.filter(
                  error =>
                      !overlapsSortedSpans(protectedSpans, error.startIndex, error.endIndex) &&
                      (error.fix === undefined ||
                          !overlapsSortedSpans(
                              protectedSpans,
                              error.fix.range[0],
                              error.fix.range[1],
                          )),
              );
    const collected: RulePatch[] = [];

    for (const { rule, options, parsedOptions } of lintFixRules) {
        for (const patch of rule.fix({ source, root, errors, options, parsedOptions })) {
            collected.push({ ruleId: rule.meta.id, range: patch.range, text: patch.text });
        }
    }

    const { accepted, warnings } = selectPatches(collected, source);
    if (accepted.length === 0) {
        return { root: reparse ? root : undefined, code: source, appliedRules: [], warnings };
    }

    const nextSource = applyPatches(source, accepted);
    const acceptedIds = new Set(accepted.map(patch => patch.ruleId));

    return {
        root: reparse ? Parser.parse(nextSource, false, undefined, parserConfig) : undefined,
        code: nextSource,
        appliedRules: lintFixRules
            .map(({ rule }) => rule.meta.id)
            .filter(id => acceptedIds.has(id)),
        warnings,
    };
};

/** 归一化原始输入：清除 `\0`、`\x7F`，并将 CRLF 与孤立 `\r` 统一转为 LF（`\n`）。 */
const normalizeInput = (source: string): string =>
    source.replaceAll(/[\0\x7F]/gu, '').replaceAll(/\r\n?/gu, '\n');

/** 基于预编译执行计划整理纯文本 wikitext。 */
export const runTidyWithPlan = (
    plan: CompiledPlan,
    wikitext: string,
    parserConfig?: Config,
): TidyResult => {
    const cleanInput = normalizeInput(wikitext);
    const hasAstRules = plan.astRules.length > 0;
    const hasLintRules = plan.lintFixRules.length > 0;
    const root =
        hasAstRules || hasLintRules
            ? Parser.parse(cleanInput, false, undefined, parserConfig)
            : undefined;
    if (root === undefined || hasProtectedHtmlFallback(root)) {
        return {
            code: cleanInput,
            changed: cleanInput !== wikitext,
            appliedRules: [],
            warnings: [],
        };
    }

    const lintFix = hasLintRules
        ? runLintFixPhase(plan.lintFixRules, root, cleanInput, hasAstRules, parserConfig)
        : { root, code: cleanInput, appliedRules: [], warnings: [] };

    if (
        !hasAstRules ||
        lintFix.root === undefined ||
        (lintFix.root !== root && hasProtectedHtmlFallback(lintFix.root))
    ) {
        return {
            code: lintFix.code,
            changed: lintFix.code !== wikitext,
            appliedRules: lintFix.appliedRules,
            warnings: lintFix.warnings,
        };
    }

    const ast = runAstPhase(plan.astRules, lintFix.root, parserConfig);
    const code = ast.appliedRules.length > 0 ? lintFix.root.toString() : lintFix.code;

    return {
        code,
        changed: code !== wikitext,
        appliedRules: [...lintFix.appliedRules, ...ast.appliedRules],
        warnings: [...lintFix.warnings, ...ast.warnings],
    };
};

/** 基于预编译执行计划原地整理已解析的 AST 根节点。 */
export const runTidyAstWithPlan = (
    plan: CompiledPlan,
    root: Token,
    parserConfig?: Config,
): TidyResult => {
    const warnings: string[] = [];
    if (plan.lintFixIds.length > 0) {
        warnings.push(
            `tidyAst() skipped the lint-fix phase; use tidy() or disable: ${plan.lintFixIds.join(', ')}`,
        );
    }

    if (
        plan.astRules.length === 0 ||
        (root.type !== 'root' &&
            (isProtectedContentNode(root) || root.getAncestors().some(isProtectedContentNode)))
    ) {
        return { code: root.toString(), changed: false, appliedRules: [], warnings };
    }

    const before = root.toString();
    if (hasProtectedHtmlFallback(root)) {
        return { code: before, changed: false, appliedRules: [], warnings };
    }
    const ast = runAstPhase(plan.astRules, root, parserConfig);
    const { appliedRules } = ast;
    const code = appliedRules.length > 0 ? root.toString() : before;

    return {
        code,
        changed: code !== before,
        appliedRules,
        warnings: [...warnings, ...ast.warnings],
    };
};

/**
 * 对纯文本 wikitext 执行完整三阶段整理流水线（`lint-fix` -> `ast-fix` -> `ast-format`）。
 *
 * 返回的 `changed` 表示最终 `code` 与原始 `wikitext` 是否存在差异（含换行与不可见控制字符归一化）。
 */
export const runTidy = (enabled: readonly EnabledRule[], wikitext: string): TidyResult =>
    runTidyWithPlan(compilePlan(enabled), wikitext);
