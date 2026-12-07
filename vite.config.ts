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
            external: ['wikiparser-node'],
        },
    },
});
