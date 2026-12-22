import type { TranscludeToken } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import { isProtectedContentNode, readNodeConfig, someToken, walkTokens } from '../../utils/ast.js';
import { readEnumOption } from '../../utils/options.js';
import { hasTransclusionModifier } from '../../utils/template.js';

const RULE_ID = 'hygiene/duplicate-template-arg';
const MODES = ['identical', 'last'] as const;

/** 同名模板参数的去重策略。 */
export type DuplicateTemplateArgMode = (typeof MODES)[number];

/** hygiene/duplicate-template-arg 的配置选项。 */
export interface DuplicateTemplateArgOptions {
    /** 默认仅清理值源码全部一致的组，last 允许丢弃不同的早期值。 */
    readonly mode?: DuplicateTemplateArgMode;
}

const parseOptions = (options: RuleOptions): DuplicateTemplateArgMode =>
    readEnumOption(options.mode, 'mode', RULE_ID, MODES, 'identical');

/** 检查整个待删除参数，包括嵌套模板和参数名。 */
const containsProtectedContent = (arg: Token): boolean =>
    someToken(
        arg,
        node =>
            isProtectedContentNode(node) || (node.is('template') && node.modifier.includes('<!--')),
        true,
    );

const deduplicate = (token: TranscludeToken, mode: DuplicateTemplateArgMode): boolean => {
    const args = token.getAllArgs();
    const groups = new Map<string, typeof args>();
    for (const arg of args) {
        // 先完整分组，避免遗漏同名的位置参数或带注释的参数名。
        const group = groups.get(arg.name);
        if (group) {
            group.push(arg);
        } else {
            groups.set(arg.name, [arg]);
        }
    }

    let changed = false;
    for (const [name, group] of groups) {
        const lastIndex = group.length - 1;
        const last = group[lastIndex];
        if (
            !name ||
            lastIndex < 1 ||
            !last ||
            group.some(
                arg =>
                    arg.anon ||
                    arg.firstChild.childNodes.some(
                        child => child.type !== 'text' && child.type !== 'comment',
                    ),
            )
        ) {
            continue;
        }
        if (mode === 'identical') {
            const value = last.lastChild.toString();
            let allIdentical = true;
            for (let i = 0; i < lastIndex; i++) {
                if (group[i]?.lastChild.toString() !== value) {
                    allIdentical = false;
                    break;
                }
            }
            if (!allIdentical) {
                continue;
            }
        }
        let hasProtected = false;
        for (let i = 0; i < lastIndex; i++) {
            const arg = group[i];
            if (arg !== undefined && containsProtectedContent(arg)) {
                hasProtected = true;
                break;
            }
        }
        if (hasProtected) {
            continue;
        }
        for (let i = 0; i < lastIndex; i++) {
            group[i]?.remove();
        }
        changed = true;
    }
    return changed;
};

/**
 * 清理普通模板的重复显式命名参数，保留最后一项及其源码。
 * 默认按整组值源码严格比较，last 模式接受最后一项为空或与前值不同。
 * 属于 unsafe 规则，可能丢失有意保留的重复数据。跳过替换调用、动态键、
 * 位置参数冲突及删除会损失注释或受保护内容的组。
 */
export const duplicateTemplateArg = defineRule<DuplicateTemplateArgOptions>()({
    meta: {
        id: RULE_ID,
        category: 'hygiene',
        safety: 'unsafe',
        phase: 'ast-fix',
        defaultEnabled: false,
        // 先等待冗余模板前缀等规则完成值源码的化简。
        order: 10,
    },
    parseOptions,
    run({ root, options, parsedOptions }): boolean {
        const mode =
            (parsedOptions as DuplicateTemplateArgMode | undefined) ?? parseOptions(options);
        const templates: TranscludeToken[] = [];
        const [, , , subst] = readNodeConfig(root).parserFunction;
        walkTokens(root, token => {
            if (isProtectedContentNode(token)) {
                return false;
            }
            if (token.is('template')) {
                if (hasTransclusionModifier(token.modifier, subst)) {
                    return false;
                }
                templates.push(token);
            }
            return true;
        });

        // 由内向外比较，避免内层去重后外层需要再运行一次。
        let changed = false;
        for (let i = templates.length - 1; i >= 0; i--) {
            const token = templates[i];
            if (token !== undefined && deduplicate(token, mode)) {
                changed = true;
            }
        }
        return changed;
    },
});
