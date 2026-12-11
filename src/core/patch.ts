import type { TextPatch } from './types.js';

/** 附带来源规则 ID 的文本补丁。 */
export interface RulePatch extends TextPatch {
    readonly ruleId: string;
}

/** 补丁冲突过滤结果。 */
export interface PatchSelection {
    /** 通过校验且互不重叠的补丁列表。 */
    accepted: RulePatch[];
    /** 被忽略或因冲突跳过的补丁说明。 */
    warnings: string[];
}

interface AcceptedSpan {
    readonly start: number;
    readonly end: number;
    readonly ruleId: string;
    readonly order: number;
}

interface AcceptedPoint {
    readonly offset: number;
    readonly ruleId: string;
    readonly order: number;
}

/** 查找首个满足单调条件的元素，未命中时返回数组长度。 */
const lowerBound = <T>(items: readonly T[], matches: (item: T) => boolean): number => {
    let lo = 0;
    let hi = items.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        const item = items[mid];
        if (item !== undefined && !matches(item)) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    return lo;
};

/**
 * 判断目标半开区间 `[rangeStart, rangeEnd)`（含零宽点）是否与有序、互不重叠的区间表相交。
 */
export const overlapsSortedSpans = (
    spans: ReadonlyArray<readonly [number, number]>,
    rangeStart: number,
    rangeEnd: number,
): boolean => {
    const index = lowerBound(spans, ([, end]) => end > rangeStart);
    const candidate = spans[index];
    return (
        candidate !== undefined &&
        (rangeStart === rangeEnd ? candidate[0] <= rangeStart : candidate[0] < rangeEnd)
    );
};

/**
 * 校验补丁区间并过滤无改动补丁与重叠冲突，越界或冲突补丁会记录到 `warnings` 中。
 *
 * 非零宽区间按半开区间重叠判定；零宽插入 `[p, p)` 若落在非零宽替换 `[s, e)` 的
 * 起点或内部（`s <= p < e`）亦视为冲突。同一偏移上的多个零宽插入均可保留，
 * 并在应用时按接受顺序依次拼接。
 */
export const selectPatches = (patches: readonly RulePatch[], source: string): PatchSelection => {
    const accepted: RulePatch[] = [];
    const warnings: string[] = [];
    const nonEmpty: AcceptedSpan[] = [];
    const zeroPoints: AcceptedPoint[] = [];
    const zeroPointOffsets = new Set<number>();

    for (const patch of patches) {
        const [start, end] = patch.range;
        if (
            !Number.isInteger(start) ||
            !Number.isInteger(end) ||
            start < 0 ||
            end < start ||
            end > source.length
        ) {
            warnings.push(
                `Ignored patch with out-of-range span [${start}, ${end}) from "${patch.ruleId}".`,
            );
            continue;
        }

        if (source.slice(start, end) === patch.text) {
            continue;
        }

        if (start === end) {
            const idx = lowerBound(nonEmpty, (span) => span.end > start);
            const hit = nonEmpty[idx];
            if (hit !== undefined && hit.start <= start) {
                warnings.push(
                    `Skipped overlapping patch from "${patch.ruleId}" at [${start}, ${end}) because it collides with "${hit.ruleId}".`,
                );
                continue;
            }
            const order = accepted.length;
            accepted.push(patch);
            if (!zeroPointOffsets.has(start)) {
                zeroPointOffsets.add(start);
                const entry: AcceptedPoint = { offset: start, ruleId: patch.ruleId, order };
                const lastPt = zeroPoints.at(-1);
                if (lastPt === undefined || start > lastPt.offset) {
                    zeroPoints.push(entry);
                } else {
                    zeroPoints.splice(
                        lowerBound(zeroPoints, (point) => point.offset >= start),
                        0,
                        entry,
                    );
                }
            }
            continue;
        }

        let earliestCollision: { readonly ruleId: string; readonly order: number } | undefined;

        const lastSpan = nonEmpty.at(-1);
        const spanInsertIdx =
            lastSpan === undefined || lastSpan.end <= start
                ? nonEmpty.length
                : lowerBound(nonEmpty, (span) => span.end > start);

        for (let i = spanInsertIdx; i < nonEmpty.length; i++) {
            const other = nonEmpty[i];
            if (other === undefined || other.start >= end) {
                break;
            }
            if (earliestCollision === undefined || other.order < earliestCollision.order) {
                earliestCollision = other;
            }
        }

        if (zeroPoints.length > 0) {
            const ptStartIdx = lowerBound(zeroPoints, (point) => point.offset >= start);
            for (let j = ptStartIdx; j < zeroPoints.length; j++) {
                const pt = zeroPoints[j];
                if (pt === undefined || pt.offset >= end) {
                    break;
                }
                if (earliestCollision === undefined || pt.order < earliestCollision.order) {
                    earliestCollision = pt;
                }
            }
        }

        if (earliestCollision !== undefined) {
            warnings.push(
                `Skipped overlapping patch from "${patch.ruleId}" at [${start}, ${end}) because it collides with "${earliestCollision.ruleId}".`,
            );
            continue;
        }

        const order = accepted.length;
        accepted.push(patch);
        const entry: AcceptedSpan = { start, end, ruleId: patch.ruleId, order };
        if (spanInsertIdx === nonEmpty.length) {
            nonEmpty.push(entry);
        } else {
            nonEmpty.splice(spanInsertIdx, 0, entry);
        }
    }

    return { accepted, warnings };
};

/**
 * 按起始偏移升序单遍拼接无重叠文本补丁。
 *
 * 同一偏移上存在多个零宽插入时，保持传入（即规则接受）顺序依次拼接。
 */
export const applyPatches = (source: string, patches: readonly TextPatch[]): string => {
    const ordered = [...patches].sort((a, b) => a.range[0] - b.range[0] || a.range[1] - b.range[1]);
    let cursor = 0;
    let result = '';
    for (const {
        range: [start, end],
        text,
    } of ordered) {
        if (start < cursor) {
            throw new RangeError(
                `Patch span [${start}, ${end}) overlaps a previously applied patch (cursor=${cursor}); patches must be pre-filtered by "selectPatches".`,
            );
        }
        result += source.slice(cursor, start) + text;
        cursor = end;
    }
    return result + source.slice(cursor);
};
