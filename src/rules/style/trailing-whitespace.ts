import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import type { AstText } from '../../utils/ast.js';
import { PROTECTED_CONTAINER_TYPES, walkNodeRanges } from '../../utils/ast.js';

const RULE_ID = 'style/trailing-whitespace';

interface EditableTextSpan {
    readonly node: AstText;
    readonly start: number;
    readonly end: number;
    readonly cuts: Array<[number, number]>;
}

/** 一次遍历收集可编辑文本及注释的区间。 */
const collectTextRanges = (
    root: Token,
): {
    spans: EditableTextSpan[];
    comments: Array<readonly [number, number]>;
} => {
    const spans: EditableTextSpan[] = [];
    const comments: Array<readonly [number, number]> = [];
    walkNodeRanges(root, (node, start, end) => {
        if (node.type === 'text' && start < end) {
            spans.push({ node, start, end, cuts: [] });
        } else if (node.type === 'comment') {
            comments.push([start, end]);
        }
        return node === root || !PROTECTED_CONTAINER_TYPES.has(node.type);
    });

    return { spans, comments };
};

/** 跳过注释再判断缩进；跨行注释中的换行不会结束当前预格式化行。 */
const protectIndentedLines = (
    lines: ReturnType<Token['getLines']>,
    comments: ReadonlyArray<readonly [number, number]>,
    targets: Map<number, number>,
): void => {
    let index = 0;
    let commentEnd = 0;
    let prefix = '';
    let previousIndented = false;
    for (const [line, start, end] of lines) {
        let cursor = Math.max(start, commentEnd);
        let comment = comments[index];
        while (comment && comment[0] <= end) {
            prefix += line.slice(cursor - start, comment[0] - start);
            [, commentEnd] = comment;
            cursor = commentEnd;
            comment = comments[++index];
        }
        if (cursor > end) {
            continue;
        }
        const visible = prefix + line.slice(cursor - start);
        const indented = visible.startsWith(' ');
        if (indented && (previousIndented || /[^ \t]/u.test(visible))) {
            targets.delete(end);
        }
        previousIndented = indented;
        prefix = '';
    }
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
 * - 忽略行首注释后仍以 ASCII 空格开头的预格式化行也保留行尾；缩进 `<pre>` 块打开后，仅含空格的行会继续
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
        const targets = new Map<number, number>();
        const lines = root.getLines();
        for (const [line, start, end] of lines) {
            // 跳过以空格开头的行（潜在缩进 `<pre>` 及其全空白延续行）。
            if (line.startsWith(' ')) {
                continue;
            }
            let trimStart = line.length;
            while (line[trimStart - 1] === ' ' || line[trimStart - 1] === '\t') {
                trimStart--;
            }
            if (trimStart < line.length) {
                targets.set(end, start + trimStart);
            }
        }

        if (targets.size === 0) {
            return false;
        }

        const { spans, comments } = collectTextRanges(root);
        if (spans.length === 0) {
            return false;
        }
        if (comments.length > 0) {
            protectIndentedLines(lines, comments, targets);
        }

        let spanIdx = 0;
        let hasCuts = false;

        for (const [end, trimStart] of targets) {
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
