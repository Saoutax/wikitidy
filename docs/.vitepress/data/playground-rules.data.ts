import { defineLoader } from 'vitepress';
import { loadRuleDocs } from '../shared/rule-docs.js';
import type { RuleDocMeta } from '../shared/rule-meta.js';

declare const data: readonly RuleDocMeta[];
export { data };

export default defineLoader({
    watch: ['../../rules/**/*.md'],
    load: () => loadRuleDocs('en').map(({ meta }) => meta),
});
