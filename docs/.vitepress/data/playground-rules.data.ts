import { defineLoader } from 'vitepress';
import { loadRuleDocs } from '../shared/rule-docs.js';
import type { DocLocale, RuleDocMeta } from '../shared/rule-meta.js';

declare const data: Readonly<Record<DocLocale, readonly RuleDocMeta[]>>;
export { data };

const loadRules = (locale: DocLocale): RuleDocMeta[] =>
    loadRuleDocs(locale).map(({ meta }) => meta);

export default defineLoader({
    watch: ['../../rules/**/*.md', '../../zh/rules/**/*.md'],
    load: () => ({ en: loadRules('en'), zh: loadRules('zh') }),
});
