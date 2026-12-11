import { defineConfig } from 'vitest/config';
import { browserParserPlugin } from './browser-parser-plugin.js';
import { playgroundRuleIds } from './rules.js';

export default defineConfig({
    plugins: [browserParserPlugin()],
    ssr: { noExternal: ['wikiparser-node'] },
    test: {
        include: [
            ...playgroundRuleIds.map((id) => `tests/rules/${id}.test.ts`),
            'docs/.vitepress/playground/playground.test.ts',
        ],
        environment: 'node',
    },
});
