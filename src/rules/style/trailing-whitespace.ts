import type { AST } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { PROTECTED_CONTAINER_TYPES } from '../../utils/ast.js';

const RULE_ID = 'style/trailing-whitespace';

const TRAILING_ASCII_WHITESPACE = /[ \t]+$/u;

type AstNodes = Token['childNodes'][number];
type AstTextNode = Extract<AstNodes, { readonly type: 'text' }>;

interface EditableTextSpan {
    readonly node: AstTextNode;
    readonly start: number;
    readonly end: number;
    readonly cuts: Array<[number, number]>;
}

/** 借助 `root.json()` 单遍线性收集所有可编辑文本节点相对 `root` 的偏移区间。 */
const collectEditableTextSpans = (root: Token): EditableTextSpan[] => {
    const jsonRoot = root.json();
    const [baseOffset] = jsonRoot.range;
    const spans: EditableTextSpan[] = [];
    const stack: Array<readonly [AstNodes, AST]> = [[root, jsonRoot]];

    for (let pair = stack.pop(); pair !== undefined; pair = stack.pop()) {
        const [current, jsonNode] = pair;
        if (current.type === 'text') {
            if (current.length > 0) {
                const start = jsonNode.range[0] - baseOffset;
                spans.push({
                    node: current,
                    start,
                    end: start + current.length,
                    cuts: [],
                });
            }
            continue;
        }
        if (current !== root && PROTECTED_CONTAINER_TYPES.has(current.type)) {
            continue;
        }
        const { childNodes } = current;
        const jsonChildren = jsonNode.childNodes ?? [];
        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            const jsonChild = jsonChildren[i];
            if (child !== undefined && jsonChild !== undefined) {
                stack.push([child, jsonChild]);
            }
        }
    }

    return spans;
};

/**
 * 检查 `[rangeStart, rangeEnd)` 是否完全由有序的 `spans` 覆盖，
 * 并返回命中的切片及其在对应 `AstText` 节点内的局部区间。
 */
const matchCoveredSpans = (
    spans: readonly EditableTextSpan[],
    startIdx: number,
    rangeStart: number,
    rangeEnd: number,
): {
    nextIdx: number;
    matches: Array<{ span: EditableTextSpan; localStart: number; localEnd: number }>;
} => {
    let idx = startIdx;
    while (idx < spans.length) {
        const current = spans[idx];
        if (current === undefined || current.end > rangeStart) {
            break;
        }
        idx++;
    }

    let cursor = rangeStart;
    let scanIdx = idx;
    const matches: Array<{ span: EditableTextSpan; localStart: number; localEnd: number }> = [];

    while (scanIdx < spans.length && cursor < rangeEnd) {
        const span = spans[scanIdx];
        if (span === undefined || span.start > cursor) {
            // 存在未被可编辑文本节点覆盖的间隙（即落入受保护节点），整段放弃。
            return { nextIdx: idx, matches: [] };
        }
        const overlapEnd = Math.min(rangeEnd, span.end);
        matches.push({
            span,
            localStart: cursor - span.start,
            localEnd: overlapEnd - span.start,
        });
        cursor = overlapEnd;
        if (cursor >= span.end) {
            scanIdx++;
        }
    }

    if (cursor < rangeEnd) {
        return { nextIdx: idx, matches: [] };
    }
    return { nextIdx: scanIdx, matches };
};

const applyCutsToSpan = (span: EditableTextSpan): void => {
    const { data } = span.node;
    let next = '';
    let pos = 0;

    for (const [cutStart, cutEnd] of span.cuts) {
        if (cutStart > pos) {
            next += data.slice(pos, cutStart);
        }
        pos = cutEnd;
    }
    if (pos < data.length) {
        next += data.slice(pos);
    }

    span.node.replaceData(next);
};

/**
 * 移除行尾及纯空白行中不影响 MediaWiki 渲染的 ASCII 空格与制表符（`[ \t]+`）。
 *
 * **安全边界（`safe`）**：
 * - 跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 等 `ext` 节点、HTML 注释、
 *   模板/解析器函数/参数及标签属性内部；
 * - 跳过以 ASCII 空格开头的行（含全空白行）：缩进 `<pre>` 块打开后，仅含空格的行会继续
 *   pre 块，清空其行首空格会把一个 pre 拆成两个，改变渲染语义；
 * - 以制表符开头的空白行仍可清理（MediaWiki 中制表符行首不触发 pre）；
 * - 保留 `\u00A0`、`\u3000` 等在 MediaWiki/HTML 中不会被折叠的 Unicode 空白字符；
 * - 一并清理文档末尾（无尾随换行符）的行尾空格。
 */
export const trailingWhitespace = defineRule({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        // 显式声明权重 0：位于 `style/trailing-categories`（-10）之后、`style/heading-blank-lines`（10）之前。
        order: 0,
        defaultEnabled: true,
    },
    run({ root }): boolean {
        const targets: Array<readonly [number, number]> = [];
        for (const [line, , end] of root.getLines()) {
            const match = TRAILING_ASCII_WHITESPACE.exec(line);
            if (match === null) {
                continue;
            }
            // 跳过以空格开头的行（潜在缩进 `<pre>` 及其全空白延续行）。
            if (line.startsWith(' ')) {
                continue;
            }
            targets.push([end - match[0].length, end]);
        }

        if (targets.length === 0) {
            return false;
        }

        const spans = collectEditableTextSpans(root);
        if (spans.length === 0) {
            return false;
        }

        let spanIdx = 0;
        let hasCuts = false;

        for (const [trimStart, end] of targets) {
            const { nextIdx, matches } = matchCoveredSpans(spans, spanIdx, trimStart, end);
            spanIdx = nextIdx;
            if (matches.length === 0) {
                continue;
            }

            for (const { span, localStart, localEnd } of matches) {
                span.cuts.push([localStart, localEnd]);
            }
            hasCuts = true;
        }

        if (!hasCuts) {
            return false;
        }

        for (const span of spans) {
            if (span.cuts.length > 0) {
                applyCutsToSpan(span);
            }
        }
        return true;
    },
});
