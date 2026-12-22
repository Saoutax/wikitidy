import { describe, expect, it } from 'vitest';
import { buildDiffRows } from './diff.js';

describe('试用页差异', () => {
    it('为短行标记字符变化', () => {
        expect(buildDiffRows('==甲==', '== 甲 ==')).toEqual([
            {
                kind: 'del',
                parts: [
                    { text: '==', mark: false },
                    { text: '甲', mark: false },
                    { text: '==', mark: false },
                ],
            },
            {
                kind: 'add',
                parts: [
                    { text: '==', mark: false },
                    { text: ' ', mark: true },
                    { text: '甲', mark: false },
                    { text: ' ', mark: true },
                    { text: '==', mark: false },
                ],
            },
        ]);
    });

    it('超长的变更行仅显示行级差异', () => {
        const input = 'a'.repeat(4000);
        const output = 'b'.repeat(4000);
        expect(buildDiffRows(input, output)).toEqual([
            { kind: 'del', parts: [{ text: input, mark: false }] },
            { kind: 'add', parts: [{ text: output, mark: false }] },
        ]);
    });

    it('输入与输出完全相同时返回空差异', () => {
        expect(buildDiffRows('未变更\n', '未变更\n')).toEqual([]);
    });

    it.each([
        ['同一行\n', '同一行', 'add'],
        ['同一行', '同一行\n', 'del'],
        ['某行\n旧', '某行\n新\n', 'del'],
    ])('标出仅一侧缺失的末尾换行 %#', (input, output, kind) => {
        const missing = buildDiffRows(input, output)?.filter(row => row.missingNewline);
        expect(missing).toEqual([expect.objectContaining({ kind })]);
    });

    it('差异行数超出显示上限时跳过渲染', () => {
        const lines = '相同内容\n'.repeat(2000);
        expect(buildDiffRows(`${lines}旧`, `${lines}新`)).toBeUndefined();
    });
});
