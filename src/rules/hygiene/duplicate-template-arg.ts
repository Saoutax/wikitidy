import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import { isProtectedContentNode, readNodeConfig, walkTokens } from '../../utils/ast.js';
import { readEnumOption } from '../../utils/options.js';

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
const containsProtectedContent = (arg: Token): boolean => {
    let found = false;
    walkTokens(arg, (node) => {
        if (
            isProtectedContentNode(node) ||
            (node.is('template') && node.modifier.includes('<!--'))
        ) {
            found = true;
        }
        return !found;
    });
    return found;
};

const deduplicate = (token: Token, mode: DuplicateTemplateArgMode): boolean => {
    if (!token.is('template')) {
        return false;
    }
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
        const last = group.at(-1);
        if (
            !name ||
            group.length < 2 ||
            !last ||
            group.some(
                (arg) =>
                    arg.anon ||
                    arg.firstChild.childNodes.some(
                        (child) => child.type !== 'text' && child.type !== 'comment',
                    ),
            )
        ) {
            continue;
        }
        const earlier = group.slice(0, -1);
        if (mode === 'identical') {
            const value = last.lastChild.toString();
            if (earlier.some((arg) => arg.lastChild.toString() !== value)) {
                continue;
            }
        }
        if (earlier.some(containsProtectedContent)) {
            continue;
        }
        for (const arg of earlier) {
            arg.remove();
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
        const templates: Token[] = [];
        const [, , , subst] = readNodeConfig(root).parserFunction;
        walkTokens(root, (token) => {
            if (isProtectedContentNode(token)) {
                return false;
            }
            if (token.is('template')) {
                const modifier = token.modifier.replaceAll(/<!--[\s\S]*?(?:-->|$)/gu, '').trim();
                if (modifier && subst.includes(modifier.slice(0, -1).toLowerCase())) {
                    return false;
                }
                templates.push(token);
            }
            return true;
        });

        // 由内向外比较，避免内层去重后外层需要再运行一次。
        let changed = false;
        for (const token of templates.reverse()) {
            if (deduplicate(token, mode)) {
                changed = true;
            }
        }
        return changed;
    },
});
