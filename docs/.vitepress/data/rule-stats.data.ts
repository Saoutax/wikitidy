import { defineLoader } from 'vitepress';
import { loadRuleDocs } from '../shared/rule-docs.js';
import { RULE_CATEGORIES, type RuleCategory } from '../shared/rule-meta.js';

/** 单个规则分类的统计指标。 */
export interface RuleCategoryStats {
    readonly category: RuleCategory;
    readonly total: number;
    readonly zeroConfigCount: number;
    readonly unsafeCount: number;
}

/** 首页展示用的全量规则统计数据。 */
export interface RuleStatsData {
    readonly total: number;
    readonly zeroConfigTotal: number;
    readonly byCategory: Readonly<Record<RuleCategory, RuleCategoryStats>>;
}

declare const data: RuleStatsData;
export { data };

export default defineLoader({
    watch: ['../../rules/**/*.md', '../../zh/rules/**/*.md'],
    load(): RuleStatsData {
        const docs = loadRuleDocs('en');
        const counters: Record<
            RuleCategory,
            { total: number; zeroConfigCount: number; unsafeCount: number }
        > = {
            style: { total: 0, zeroConfigCount: 0, unsafeCount: 0 },
            lint: { total: 0, zeroConfigCount: 0, unsafeCount: 0 },
            hygiene: { total: 0, zeroConfigCount: 0, unsafeCount: 0 },
        };

        for (const entry of docs) {
            const bucket = counters[entry.meta.category];
            bucket.total += 1;
            if (entry.meta.zeroConfigEnabled) {
                bucket.zeroConfigCount += 1;
            }
            if (entry.meta.safety === 'unsafe') {
                bucket.unsafeCount += 1;
            }
        }

        const byCategory: Record<RuleCategory, RuleCategoryStats> = {
            style: { category: 'style', ...counters.style },
            lint: { category: 'lint', ...counters.lint },
            hygiene: { category: 'hygiene', ...counters.hygiene },
        };

        let total = 0;
        let zeroConfigTotal = 0;
        for (const category of RULE_CATEGORIES) {
            total += byCategory[category].total;
            zeroConfigTotal += byCategory[category].zeroConfigCount;
        }

        return {
            total,
            zeroConfigTotal,
            byCategory,
        };
    },
});
