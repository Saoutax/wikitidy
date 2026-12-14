import { oxfmtConfig } from '@saoutax/config/oxfmt';
import { defineConfig } from 'oxfmt';

export default defineConfig({
    ...oxfmtConfig,
    ignorePatterns: [
        'dist/**',
        'node_modules/**',
        'docs/.vitepress/cache/**',
        'docs/.vitepress/dist/**',
        'CHANGELOG.md',
        'pnpm-lock.yaml',
    ],
});
