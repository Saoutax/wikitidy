import { defineConfig } from 'vitest/config';
import { REPO_ROOT } from '../shared/rule-docs.js';
import { browserParserPlugin } from './browser-parser-plugin.js';
import { playgroundRuleIds } from './rules.js';

export default defineConfig({
    root: REPO_ROOT,
    plugins: [browserParserPlugin()],
    ssr: { noExternal: ['wikiparser-node'] },
    test: {
        name: 'playground',
        include: [
            ...playgroundRuleIds.map(id => `tests/rules/${id}.test.ts`),
            'docs/.vitepress/playground/*.test.ts',
        ],
        benchmark: { include: [] },
        environment: 'node',
    },
});
