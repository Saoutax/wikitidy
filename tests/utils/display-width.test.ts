import { describe, expect, it } from 'vitest';
import { countCodePoints, getEastAsianDisplayWidth } from '../../src/utils/display-width.js';

describe('display-width utils', () => {
    it('counts code points accurately including surrogate pairs', () => {
        expect(countCodePoints('')).toBe(0);
        expect(countCodePoints('abc')).toBe(3);
        expect(countCodePoints('名称')).toBe(2);
        // CJK 扩展 B 字符（U+20000，UTF-16 占 2 码元，码点数为 1）
        expect(countCodePoints('𠀀')).toBe(1);
        expect(countCodePoints('a𠀀中')).toBe(3);
    });

    it('computes East Asian display width for ASCII, CJK, Kana, Hangul and fullwidth symbols', () => {
        expect(getEastAsianDisplayWidth('')).toBe(0);
        expect(getEastAsianDisplayWidth('name')).toBe(4);
        expect(getEastAsianDisplayWidth('名称')).toBe(4);
        expect(getEastAsianDisplayWidth('名前_1')).toBe(6);
        expect(getEastAsianDisplayWidth('ひらがな')).toBe(8);
        expect(getEastAsianDisplayWidth('カタカナ')).toBe(8);
        expect(getEastAsianDisplayWidth('한글')).toBe(4);
        // 全角 ASCII 与 CJK 标点计 2 列
        expect(getEastAsianDisplayWidth('ＡＢ（１）')).toBe(10);
        expect(getEastAsianDisplayWidth('、。')).toBe(4);
        // 半角片假名（U+FF66..U+FF9F）计 1 列
        expect(getEastAsianDisplayWidth('ｱｲｳ')).toBe(3);
        // CJK 扩展 B 汉字计 2 列
        expect(getEastAsianDisplayWidth('𠀀')).toBe(2);
    });

    it('treats combining marks, zero-width format chars and ASCII controls as zero width', () => {
        // e + 组合重音符 U+0301 -> 视觉占 1 列
        expect(getEastAsianDisplayWidth('e\u0301')).toBe(1);
        expect(countCodePoints('e\u0301')).toBe(2);
        // 零宽空格 U+200B / 控制字符计 0 列
        expect(getEastAsianDisplayWidth('a\u200Bb')).toBe(2);
        expect(getEastAsianDisplayWidth('a\t\nb')).toBe(2);
    });
});
