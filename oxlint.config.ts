import { oxlintConfig } from '@saoutax/config/oxlint';
import { defineConfig } from 'oxlint';

export default defineConfig({
    ...oxlintConfig,
    plugins: [...(oxlintConfig.plugins ?? []), 'vue'],
    rules: {
        ...oxlintConfig.rules,
        'typescript/no-unsafe-type-assertion': 'off',
    },
    ignorePatterns: [
        'dist/**',
        'node_modules/**',
        'docs/.vitepress/cache/**',
        'docs/.vitepress/dist/**',
    ],
    overrides: [
        ...(oxlintConfig.overrides ?? []),
        {
            files: ['src/**'],
            rules: {
                'unicorn/no-array-sort': 'off',
            },
        },
        {
            files: ['bench/**/*.bench.ts'],
            rules: {
                'vitest/expect-expect': 'off',
            },
        },
        {
            files: ['docs/.vitepress/**'],
            rules: {
                'import/no-unassigned-import': ['warn', { allow: ['**/*.css'] }],
            },
        },
        {
            files: [
                'docs/.vitepress/playground/client.ts',
                'docs/.vitepress/playground/tidy.worker.ts',
            ],
            rules: {
                'unicorn/prefer-add-event-listener': 'off',
                'unicorn/require-post-message-target-origin': 'off',
            },
        },
        {
            files: ['docs/.vitepress/**/*.vue'],
            rules: {
                'unicorn/filename-case': ['error', { case: 'pascalCase' }],
                'vue/define-props-declaration': ['error', 'type-based'],
                'vue/define-emits-declaration': ['error', 'type-based'],
                'vue/no-import-compiler-macros': 'error',
                'vue/no-multiple-slot-args': 'error',
                'vue/no-required-prop-with-default': 'error',
                'vue/next-tick-style': ['error', 'promise'],
                'vue/require-typed-ref': 'error',
                'vue/prop-name-casing': ['error', 'camelCase'],
            },
        },
    ],
});
