import Parser from 'wikiparser-node';
import { collectProtectedContentSpans } from '../utils/ast.js';
import type { RulePatch } from './patch.js';
import { applyPatches, selectPatches } from './patch.js';
import type { AstEntry, EnabledRule, LintFixEntry, TidyResult, Token } from './types.js';
import { isAstEntry, isLintFixEntry } from './types.js';

const rangeOverlapsSpan = (
    spanStart: number,
    spanEnd: number,
    rangeStart: number,
    rangeEnd: number,
): boolean =>
    rangeStart === rangeEnd
        ? spanStart <= rangeStart && rangeStart < spanEnd
        : rangeStart < spanEnd && spanStart < rangeEnd;

/**
 * 按顺序执行 AST 阶段规则（原地修改）。
 *
 * 规则抛出的异常不会被吞掉，直接向上层调用方传播。
 */
export const runAstPhase = (
    astRules: readonly AstEntry[],
    root: Token,
): { appliedRules: string[] } => {
    const appliedRules: string[] = [];
    const trailingMetadataNodes = new Set<Token>();
    for (const { rule, options } of astRules) {
        if (rule.run({ root, options, trailingMetadataNodes })) {
            appliedRules.push(rule.meta.id);
        }
    }
    return { appliedRules };
};

/**
 * 第一阶段（`lint-fix`）：收集所有已启用 `lint-fix` 规则产出的文本补丁，
 * 过滤越界或重叠冲突后单遍改写源码，并重新解析为 AST 供后续阶段使用。
 */
const runLintFixPhase = (
    lintFixRules: readonly LintFixEntry[],
    source: string,
): { root: Token; appliedRules: string[]; warnings: string[] } => {
    // `source` 已由 `normalizeInput` 归一化，直接作为 lint 偏移与补丁应用的基准。
    const root = Parser.parse(source);
    const rawErrors = root.lint();
    const protectedSpans = rawErrors.length > 0 ? collectProtectedContentSpans(root) : [];
    const errors =
        protectedSpans.length === 0
            ? rawErrors
            : rawErrors.filter(
                  (error) =>
                      !protectedSpans.some(
                          ([start, end]) =>
                              rangeOverlapsSpan(start, end, error.startIndex, error.endIndex) ||
                              (error.fix !== undefined &&
                                  rangeOverlapsSpan(
                                      start,
                                      end,
                                      error.fix.range[0],
                                      error.fix.range[1],
                                  )),
                      ),
              );
    const collected: RulePatch[] = [];

    for (const { rule, options } of lintFixRules) {
        for (const patch of rule.fix({ source, root, errors, options })) {
            collected.push({ ruleId: rule.meta.id, range: patch.range, text: patch.text });
        }
    }

    const { accepted, warnings } = selectPatches(collected, source);
    if (accepted.length === 0) {
        return { root, appliedRules: [], warnings };
    }

    const nextSource = applyPatches(source, accepted);
    const acceptedIds = new Set(accepted.map((patch) => patch.ruleId));

    return {
        root: Parser.parse(nextSource),
        appliedRules: lintFixRules
            .map(({ rule }) => rule.meta.id)
            .filter((id) => acceptedIds.has(id)),
        warnings,
    };
};

/**
 * 归一化原始输入：先清除 `\0`、`\x7F`，再将 CRLF 与孤立 `\r` 统一转为 LF（`\n`）。
 *
 * `wikiparser-node` 内部仅清洗行尾 `\r`，位于行首或行中的孤立 `\r` 不仅在序列化时
 * 可能变成 `\r\n` 破坏幂等性，直接删除也会导致受保护上下文与文本粘连，因此统一转为 `\n`。
 */
const normalizeInput = (source: string): string =>
    source.replaceAll(/[\0\x7F]/gu, '').replaceAll(/\r\n?/gu, '\n');

/**
 * 对纯文本 wikitext 执行完整三阶段整理流水线（`lint-fix` -> `ast-fix` -> `ast-format`）。
 *
 * 返回的 `changed` 表示最终 `code` 与原始 `wikitext` 是否存在差异（含换行与不可见控制字符归一化）；
 * 仅以最终文本为准，规则实际执行但净文本效果为零（如等值替换）时 `changed` 为 `false`。
 */
export const runTidy = (enabled: readonly EnabledRule[], wikitext: string): TidyResult => {
    const cleanInput = normalizeInput(wikitext);
    const lintFixRules = enabled.filter(isLintFixEntry);
    const lintFix =
        lintFixRules.length > 0
            ? runLintFixPhase(lintFixRules, cleanInput)
            : { root: Parser.parse(cleanInput), appliedRules: [], warnings: [] };

    const ast = runAstPhase(enabled.filter(isAstEntry), lintFix.root);
    const code = lintFix.root.toString();

    return {
        code,
        changed: code !== wikitext,
        appliedRules: [...lintFix.appliedRules, ...ast.appliedRules],
        warnings: lintFix.warnings,
    };
};

/**
 * 仅执行 AST 阶段整理（`ast-fix` -> `ast-format`）。
 *
 * 已启用的 `lint-fix` 规则因依赖源码偏移会被跳过并通过 `warnings` 提示；
 * 调用方应保证传入的 AST 基于与 `tidy()` 一致的归一化输入解析，以维持幂等性。
 */
export const runTidyAst = (enabled: readonly EnabledRule[], root: Token): TidyResult => {
    const warnings: string[] = [];
    const lintFixIds = enabled.filter(isLintFixEntry).map(({ rule }) => rule.meta.id);
    if (lintFixIds.length > 0) {
        warnings.push(
            `tidyAst() skipped the lint-fix phase; use tidy() or disable: ${lintFixIds.join(', ')}`,
        );
    }

    const before = root.toString();
    const { appliedRules } = runAstPhase(enabled.filter(isAstEntry), root);
    const code = root.toString();

    return { code, changed: code !== before, appliedRules, warnings };
};
