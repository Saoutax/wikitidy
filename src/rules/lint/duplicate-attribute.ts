import { defineRule } from '../../core/define-rule.js';
import type { TextPatch, Token } from '../../core/types.js';
import { createElementIndexLocator } from '../../utils/ast.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/duplicate-attribute';

/** 表格同名属性后者生效：仅当所有同名项取值相同时，才可删除除最后一项外的各项。 */
const canRemoveTableAttribute = (token: Token): boolean => {
    if (!token.is('table-attr')) {
        return false;
    }
    const attributes = token.parentNode?.getAttrTokens(token.name) ?? [];
    const last = attributes.at(-1);
    if (token === last) {
        return false;
    }
    const value = last?.lastChild.toString();
    return attributes.every(attribute => attribute.lastChild.toString() === value);
};

/**
 * 应用上游针对标签和 wikitext 表格重复属性的修复，移除可安全删除的重复项
 * （例如 `<span id="a" id="a">` -> `<span id="a">`）。
 *
 * **安全边界（`safe`）**：
 * - 仅采纳 `no-duplicate` 中删除单个属性的 `LintError.fix`；
 * - wikitext 表格中同名属性以最后一项为准，仅当所有同名项取值相同时才去重并保留最后一项。
 */
export const duplicateAttribute = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ root, errors }): TextPatch[] {
        const locateElement = createElementIndexLocator(root);
        return collectLintFixes(errors, (error, fix) => {
            if (
                error.rule !== 'no-duplicate' ||
                fix.text !== '' ||
                fix.range[0] !== error.startIndex ||
                fix.range[1] !== error.endIndex
            ) {
                return false;
            }
            // 诊断从属性名开始，最近的属性祖先即被删除的属性。
            const attribute = locateElement(error.startIndex)
                ?.getAncestors()
                .find(
                    parent =>
                        parent.type === 'html-attr' ||
                        parent.type === 'ext-attr' ||
                        parent.type === 'table-attr',
                );
            return (
                attribute !== undefined &&
                (attribute.type !== 'table-attr' || canRemoveTableAttribute(attribute))
            );
        });
    },
});
