import { describe, expect, it } from 'vitest';
import { tidy } from '../../src/index.js';

describe('three-phase pipeline fixture', () => {
    it('chains lint-fix, ast-fix and ast-format idempotently', () => {
        const input = [
            '==导语<!--keep-->==',
            '这里有<b>粗体</b/>、[[示例页面|示例页面]]与[[#节|#节]]，以及<nowiki>==保留==</nowiki>。',
        ].join('\n');

        const expected = [
            '== 导语<!--keep--> ==',
            '这里有<b>粗体</b>、[[示例页面]]与[[#节|#节]]，以及<nowiki>==保留==</nowiki>。',
        ].join('\n');

        const first = tidy(input, { categories: { lint: 'on', hygiene: 'on' } });
        expect(first).toEqual({
            code: expected,
            changed: true,
            appliedRules: [
                'lint/self-closing-end-tag',
                'hygiene/redundant-link-pipe',
                'style/heading-space',
            ],
            warnings: [],
        });

        const second = tidy(first.code, { categories: { lint: 'on', hygiene: 'on' } });
        expect(second).toEqual({
            code: expected,
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });
});
