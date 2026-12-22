import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        projects: [
            {
                test: {
                    name: 'library',
                    include: ['tests/**/*.test.ts'],
                    benchmark: { include: ['bench/**/*.bench.ts'] },
                    environment: 'node',
                },
            },
            './docs/.vitepress/playground/vitest.config.ts',
        ],
    },
});
