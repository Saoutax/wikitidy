import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import {
    isHorizontalWhitespaceOnly,
    PROTECTED_CONTAINER_TYPES,
    walkTokens,
} from '../../utils/ast.js';
import { readBooleanOption } from '../../utils/options.js';

const RULE_ID = 'style/list-marker-space';

/** `style/list-marker-space` 规则的配置选项。 */
export interface ListMarkerSpaceOptions {
    /** 是否同时规范化定义列表与缩进标记（`;` 与 `:`），默认为 `true`。 */
    readonly includeDefinition?: boolean;
}

const parseOptions = (options: RuleOptions): boolean =>
    readBooleanOption(options.includeDefinition, 'includeDefinition', RULE_ID, true);

const isEmptyListRange = (range: Token): boolean =>
    range.childNodes.length === 0 ||
    range.childNodes.every(
        (child) => child.type === 'text' && isHorizontalWhitespaceOnly(child.data),
    );

const trimLeadingRangeSpaces = (range: Token): boolean => {
    const first = range.firstChild;
    if (first?.type === 'text') {
        const trimmed = first.data.replace(/^[ \t]+/u, '');
        if (trimmed !== first.data) {
            first.replaceData(trimmed);
            return true;
        }
    }
    return false;
};

const normalizeListToken = (listToken: Token, includeDefinition: boolean): boolean => {
    const markerNode = listToken.firstChild;
    if (markerNode?.type !== 'text') {
        return false;
    }

    const markerOnly = markerNode.data.replace(/[ \t]+$/u, '');
    // 仅跳过末级为 `;` / `:` 的定义列表标记；`:*`、`;*` 等末级为 ul/ol 的混合标记仍规范化。
    if (!includeDefinition && /[;:]$/u.test(markerOnly)) {
        return false;
    }

    const range = listToken.nextSibling;
    if (range?.type !== 'list-range' || isEmptyListRange(range)) {
        return false;
    }
    // 嵌套定义列表可能将连续的行首标记拆到 range 内；只在最内侧标记后整理空格。
    if (range.firstChild?.type === 'list') {
        return false;
    }

    let changed = false;
    const expectedMarker = `${markerOnly} `;
    if (markerNode.data !== expectedMarker) {
        markerNode.replaceData(expectedMarker);
        changed = true;
    }

    if (trimLeadingRangeSpaces(range)) {
        changed = true;
    }

    return changed;
};

const normalizeDdToken = (ddToken: Token): boolean => {
    const range = ddToken.nextSibling;
    if (range?.type !== 'list-range' || isEmptyListRange(range)) {
        return false;
    }

    const first = range.firstChild;
    if (first?.type === 'text') {
        const expected = ` ${first.data.replace(/^[ \t]+/u, '')}`;
        if (first.data !== expected) {
            first.replaceData(expected);
            return true;
        }
        return false;
    }

    range.insertAt(' ', 0);
    return true;
};

/**
 * 规范化列表标记（`*`、`#` 以及可选的 `;`、`:`）后的空白为单个 ASCII 空格。
 *
 * **安全边界（`safe`）**：
 * - 跳过模板、解析器函数、扩展标签与注释等受保护上下文；
 * - 跳过空列表项（如单独一行的 `*`），避免引入行尾空格；
 * - 保持连续的嵌套列表标记完整，只在完整标记之后整理空格；
 * - 对行内定义分隔符 `:`（`dd` 节点）同步规范化其后单空格。
 */
export const listMarkerSpace = defineRule<ListMarkerSpaceOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        defaultEnabled: true,
    },
    parseOptions,
    run({ root, options, parsedOptions }): boolean {
        const includeDefinition = (parsedOptions as boolean | undefined) ?? parseOptions(options);
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && PROTECTED_CONTAINER_TYPES.has(token.type)) {
                return false;
            }
            if (token.type === 'list') {
                if (normalizeListToken(token, includeDefinition)) {
                    changed = true;
                }
                return false;
            }
            if (token.type === 'dd' && includeDefinition) {
                if (normalizeDdToken(token)) {
                    changed = true;
                }
                return false;
            }
            return true;
        });

        return changed;
    },
});
