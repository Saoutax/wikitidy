import { describe, expect, it } from 'vitest';
import { createOptionDraft, optionSignature, readOptionDraft } from './option-draft.js';

describe('试用页规则选项草稿', () => {
    it('区分空值、显式默认值及布尔值，保留正则和空分隔符覆写', () => {
        let key = 0;
        const custom = {
            style: 'compact' as const,
            closingNewline: false,
            spaceAfterSeparator: 0,
            include: ['Cite web', /^Infobox/i],
            templateCustomSeparators: { Infobox: [] },
        };
        const fields = createOptionDraft('style/template-layout', custom, () => ++key);
        expect(readOptionDraft(fields)).toEqual({ options: custom, errors: {} });
        expect(optionSignature({ include: [/x/i] })).not.toBe(optionSignature({ include: ['x'] }));
    });

    it('指出无效字段，修正后生成独立的有效选项', () => {
        let key = 0;
        const draft = createOptionDraft(
            'style/template-layout',
            { minParams: 2, include: [/Tpl$/i], customSeparators: ['::'] },
            () => ++key,
        );
        const minimum = draft.find(
            (field) => field.kind === 'integer' && field.name === 'minParams',
        );
        const include = draft.find(
            (field) => field.kind === 'matchers' && field.name === 'include',
        );
        const separators = draft.find((field) => field.kind === 'strings');
        const matcher = include?.kind === 'matchers' ? include.rows[0] : undefined;
        const separator = separators?.rows[0];
        if (minimum?.kind !== 'integer' || !matcher || !separator) {
            throw new Error('模板排版缺少可编辑字段');
        }
        const valid = readOptionDraft(draft);
        minimum.value = '1.5';
        matcher.flags = 'ii';
        separator.value = '=';
        expect(readOptionDraft(draft)).toEqual({
            options: undefined,
            errors: { minParams: 'integer', include: 'regex', customSeparators: 'separator' },
        });
        expect(valid.options).toEqual({
            minParams: 2,
            include: [/Tpl$/i],
            customSeparators: ['::'],
        });

        minimum.value = '';
        matcher.flags = '';
        separator.value = '->';
        expect(readOptionDraft(draft)).toEqual({
            options: { include: [/Tpl$/], customSeparators: ['->'] },
            errors: {},
        });
    });
});
