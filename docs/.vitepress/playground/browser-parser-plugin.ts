import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const require = createRequire(import.meta.url);
const parserId = '\0wikitidy-playground-parser';

/** 将上游浏览器脚本包装为可供文档 Worker 导入的 ES 模块。 */
export const browserParserPlugin = (): Plugin => ({
    name: 'wikitidy-playground-parser',
    enforce: 'pre' as const,
    resolveId(id: string): string | undefined {
        return id === 'wikiparser-node' ? parserId : undefined;
    },
    load(id: string): string | undefined {
        if (id !== parserId) {
            return undefined;
        }
        const bundle = readFileSync(
            require.resolve('wikiparser-node/bundle/bundle-lsp.min.js'),
            'utf8',
        );
        const config = readFileSync(require.resolve('wikiparser-node/config/default.json'), 'utf8');
        const adapter = fileURLToPath(new URL('./browser-parser.ts', import.meta.url)).replaceAll(
            '\\',
            '/',
        );
        return `
import { prepareBrowserParser } from ${JSON.stringify(adapter)};
${bundle}
export default prepareBrowserParser(globalThis.Parser, ${config});
`;
    },
});
