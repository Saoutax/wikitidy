import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        target: 'node22',
        sourcemap: false,
        minify: false,
        lib: {
            entry: 'src/index.ts',
            formats: ['es'],
            fileName: () => 'index.js',
        },
        rollupOptions: {
            // 谓词形式同时覆盖主入口与潜在子路径导入（如 `wikiparser-node/extensions`），
            // 防止 peer 依赖被打入 dist。
            external: (id) => id === 'wikiparser-node' || id.startsWith('wikiparser-node/'),
        },
    },
});
