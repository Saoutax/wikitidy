import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { INCLUDE_CONTROL_TYPES, isProtectedContentNode, walkTokens } from '../../utils/ast.js';

const RULE_ID = 'hygiene/duplicate-image-option';

/** 包含图片选项列表的节点类型（`file`、`gallery-image`、`imagemap-image` 均继承自 `FileToken`）。 */
type ImageToken = Token['images'][number];

/** 单个图片选项参数节点类型（`ImageParameterToken`）。 */
type ImageParameter = ReturnType<ImageToken['getAllArgs']>[number];

/** 非内置选项或解析失败的参数名，永不参与去重。 */
const SKIPPED_PARAM_NAMES: ReadonlySet<string> = new Set(['caption', 'invalid']);

/**
 * MediaWiki 互斥图片选项组。
 *
 * 当同一互斥组内出现多个不同选项名时，整组保守跳过，避免受不同解析器优先级与前后覆盖顺序影响。
 */
const CONFLICT_GROUPS: ReadonlyArray<ReadonlySet<string>> = [
    new Set(['thumbnail', 'manualthumb', 'framed', 'frameless']),
    new Set(['left', 'right', 'center', 'none']),
    new Set(['baseline', 'sub', 'super', 'top', 'text-top', 'middle', 'bottom', 'text-bottom']),
];

/** 位于重复选项之间时可能展开为覆盖性选项的动态节点类型。 */
const DYNAMIC_NODE_TYPES: ReadonlySet<string> = new Set([
    'template',
    'magic-word',
    'arg',
    ...INCLUDE_CONTROL_TYPES,
]);

interface ParamOccurrence {
    readonly index: number;
    readonly token: ImageParameter;
}

const isImageToken = (token: Token): token is ImageToken =>
    token.is('file') || token.is('gallery-image') || token.is('imagemap-image');

/** 判断节点子树中是否包含模板、魔术字、参数或嵌入控制标签。 */
const hasDynamicDescendant = (token: Token): boolean => {
    let found = false;
    walkTokens(token, (node) => {
        if (found) {
            return false;
        }
        if (node !== token && DYNAMIC_NODE_TYPES.has(node.type)) {
            found = true;
            return false;
        }
        return true;
    });
    return found;
};

/**
 * 收集当前图片节点中存在冲突的互斥组参数名集合。
 *
 * 若某互斥组在参数列表中出现超过 1 种不同参数名，则将该组全部参数名标记为冲突并整组跳过。
 */
const collectConflictedNames = (args: readonly ImageParameter[]): Set<string> => {
    const conflicted = new Set<string>();
    for (const group of CONFLICT_GROUPS) {
        const seen = new Set<string>();
        for (const arg of args) {
            if (group.has(arg.name)) {
                seen.add(arg.name);
            }
        }
        if (seen.size > 1) {
            for (const name of group) {
                conflicted.add(name);
            }
        }
    }
    return conflicted;
};

/**
 * 提取单个图片选项可用于安全等价比对的规范化取值。
 *
 * - 无值选项（`getValue() === true`）返回 `true`；
 * - 带值选项要求全部子节点为纯文本（空值如 `link=`、`alt=` 亦允许），跳过尾随多余 `px` 的畸形宽度
 *   （如 `200pxpx`），返回 `trim()` 后的精确字面量；
 * - 任一条件不满足时返回 `undefined`，使该参数整组跳过。
 */
const extractSafeOptionValue = (param: ImageParameter): string | true | undefined => {
    const value = param.getValue();
    if (value === true) {
        return param.childNodes.length === 0 ? true : undefined;
    }
    if (!param.childNodes.every((child) => child.type === 'text')) {
        return undefined;
    }
    if (param.name === 'width' && value.endsWith('px')) {
        return undefined;
    }
    return value;
};

/**
 * 清理单个图片节点（`file`、`gallery-image`、`imagemap-image`）中安全等价的重复选项，
 * 保留首次出现并移除后续重复项。
 */
const deduplicateImageOptions = (imageToken: ImageToken): boolean => {
    const args = imageToken.getAllArgs();
    if (args.length < 2) {
        return false;
    }

    const conflictedNames = collectConflictedNames(args);
    const groups = new Map<string, ParamOccurrence[]>();

    for (let index = 0; index < args.length; index++) {
        const arg = args[index];
        if (
            arg === undefined ||
            SKIPPED_PARAM_NAMES.has(arg.name) ||
            conflictedNames.has(arg.name)
        ) {
            continue;
        }
        const occurrence: ParamOccurrence = { index, token: arg };
        const existing = groups.get(arg.name);
        if (existing !== undefined) {
            existing.push(occurrence);
        } else {
            groups.set(arg.name, [occurrence]);
        }
    }

    let dynamicFlags: boolean[] | undefined;
    const toRemove: ImageParameter[] = [];

    for (const occurrences of groups.values()) {
        if (occurrences.length < 2) {
            continue;
        }

        const [firstOccurrence] = occurrences;
        const lastOccurrence = occurrences.at(-1);
        if (firstOccurrence === undefined || lastOccurrence === undefined) {
            continue;
        }

        // 若首次与末次重复出现之间夹杂含模板/魔术字/参数/嵌入控制标签的兄弟参数，保守跳过。
        if (lastOccurrence.index - firstOccurrence.index > 1) {
            dynamicFlags ??= args.map((arg) => hasDynamicDescendant(arg));
            let hasDynamicBetween = false;
            for (let i = firstOccurrence.index + 1; i < lastOccurrence.index; i++) {
                if (dynamicFlags[i]) {
                    hasDynamicBetween = true;
                    break;
                }
            }
            if (hasDynamicBetween) {
                continue;
            }
        }

        const expectedValue = extractSafeOptionValue(firstOccurrence.token);
        if (expectedValue === undefined) {
            continue;
        }

        let allEquivalent = true;
        for (let i = 1; i < occurrences.length; i++) {
            const entry = occurrences[i];
            if (entry === undefined) {
                continue;
            }
            const currentValue = extractSafeOptionValue(entry.token);
            if (currentValue === undefined || currentValue !== expectedValue) {
                allEquivalent = false;
                break;
            }
        }

        if (!allEquivalent) {
            continue;
        }

        for (let i = 1; i < occurrences.length; i++) {
            const entry = occurrences[i];
            if (entry !== undefined) {
                toRemove.push(entry.token);
            }
        }
    }

    if (toRemove.length === 0) {
        return false;
    }

    for (const token of toRemove) {
        token.remove();
    }
    return true;
};

/**
 * 移除文件嵌入（`[[File:...]]`）、图库图片（`<gallery>`）与图像映射（`<imagemap>`）中
 * 重复出现且语义完全等价的内置图片选项，保留首次出现并移除后续重复项。
 *
 * **安全边界（`safe`）**：
 * - 依托当前 AST 绑定的 `Parser.config` 由解析器动态识别内置图片选项及本地化同义别名
 *   （例如 `thumbnail` 与 `thumb`、`200px` 与 `200像素`、`upright=1.5` 与 `upright 1.5`），不硬编码站点魔术字；
 * - 仅处理无冲突且完全等价的重复内置选项：
 *   - 跳过图注（`caption`）与未知/无效参数（`invalid`）；
 *   - 同名参数出现不同取值（如 `|100px|200px`、`|200px|100px|200px`、`|alt=a|alt=b`、`|upright|upright=0.75`）时整组跳过；
 *   - 同一互斥选项组（框架、水平对齐、垂直对齐）出现多个不同选项（如 `|left|right|left`、`|thumb|frame|thumb`）时整组跳过；
 * - 带值参数严格要求全部子节点为纯文本且 `trim()` 后字面量完全一致，并跳过尾随多余 `px` 的畸形宽度（如 `200pxpx`），
 *   自动跳过含模板、魔术字、参数、HTML 注释、嵌入控制标签或非纯文本节点的带值选项；
 * - 若某选项首次与末次重复出现之间夹杂含模板、魔术字、参数或嵌入控制标签的兄弟参数（如 `|200px|{{{size|}}}|200px`），
 *   保守跳过该选项去重；位于重复区间之外的动态参数（如末尾图注含模板）不受影响；
 * - 跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 及 HTML 注释内部。
 */
export const duplicateImageOption = defineRule({
    meta: {
        id: RULE_ID,
        category: 'hygiene',
        safety: 'safe',
        phase: 'ast-fix',
        defaultEnabled: true,
    },
    run({ root }): boolean {
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (isImageToken(token) && deduplicateImageOptions(token)) {
                changed = true;
            }
            return true;
        });

        return changed;
    },
});
