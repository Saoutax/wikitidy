import { oxlintConfig } from '@saoutax/config/oxlint';
import { defineConfig } from 'oxlint';

export default defineConfig({
    ...oxlintConfig,
    plugins: [...(oxlintConfig.plugins ?? []), 'vue'],
    ignorePatterns: [
        'dist/**',
        'node_modules/**',
        'docs/.vitepress/cache/**',
        'docs/.vitepress/dist/**',
    ],
    overrides: [
        ...(oxlintConfig.overrides ?? []),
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
