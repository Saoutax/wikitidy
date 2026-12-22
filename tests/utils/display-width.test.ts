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
        // 星界零宽字符（如变体选择符 U+E0100..U+E01EF）计 0 列
        expect(getEastAsianDisplayWidth('\u{E0100}')).toBe(0);
        expect(getEastAsianDisplayWidth('\u{E01EF}')).toBe(0);
        expect(getEastAsianDisplayWidth('字\u{E0100}')).toBe(2);
        expect(getEastAsianDisplayWidth('a\u{E0100}b\u{E01EF}')).toBe(2);
    });

    it('handles astral wide characters and lone surrogates consistently', () => {
        // 星界宽字符及其与 ASCII、星界零宽字符混排
        expect(getEastAsianDisplayWidth('\u{20000}')).toBe(2);
        expect(getEastAsianDisplayWidth('\u{20000}a')).toBe(3);
        expect(getEastAsianDisplayWidth('\u{20000}\u{E0100}')).toBe(2);
        // 孤立高/低代理按单个非宽可见字符计 1 列，且不吞掉紧随其后的正常字符或代理对
        expect(getEastAsianDisplayWidth('\ud800')).toBe(1);
        expect(getEastAsianDisplayWidth('\udc00')).toBe(1);
        expect(getEastAsianDisplayWidth('\ud800a')).toBe(2);
        expect(getEastAsianDisplayWidth('\udc00\ud800')).toBe(2);
        expect(getEastAsianDisplayWidth('a\ud800\udc00b')).toBe(3);
        expect(getEastAsianDisplayWidth('\ud800\u{20000}')).toBe(3);
    });
});
