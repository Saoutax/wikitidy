/** 零宽组合音标、封闭组合符号与格式控制字符。 */
const ZERO_WIDTH_CHAR = /^[\p{Mn}\p{Me}\p{Cf}]$/u;

/**
 * 判断单个 Unicode 码点是否为东亚宽字符或全角字符（在等宽字体下通常占 2 列）。
 *
 * 覆盖 CJK 统一表意文字及扩展区、CJK 符号与标点、日文假名、注音、
 * 韩文音节与字母、全角 ASCII 及常见全角符号区间，零外部依赖。
 */
const isEastAsianWide = (codePoint: number): boolean =>
    (codePoint >= 0x1100 && codePoint <= 0x115f) ||
    codePoint === 0x2329 ||
    codePoint === 0x232a ||
    (codePoint >= 0x2e80 && codePoint <= 0x303e) ||
    (codePoint >= 0x3040 && codePoint <= 0x3247) ||
    (codePoint >= 0x3250 && codePoint <= 0x4dbf) ||
    (codePoint >= 0x4e00 && codePoint <= 0xa4c6) ||
    (codePoint >= 0xa960 && codePoint <= 0xa97c) ||
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) ||
    (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
    (codePoint >= 0xfe10 && codePoint <= 0xfe19) ||
    (codePoint >= 0xfe30 && codePoint <= 0xfe6b) ||
    (codePoint >= 0xff01 && codePoint <= 0xff60) ||
    (codePoint >= 0xffe0 && codePoint <= 0xffe6) ||
    (codePoint >= 0x1b000 && codePoint <= 0x1b122) ||
    codePoint === 0x1b132 ||
    (codePoint >= 0x1b150 && codePoint <= 0x1b155) ||
    (codePoint >= 0x1b164 && codePoint <= 0x1b167) ||
    (codePoint >= 0x1f200 && codePoint <= 0x1f251) ||
    (codePoint >= 0x20000 && codePoint <= 0x3fffd);

/** 按 Unicode 码点个数计算字符串长度（正确处理代理对）。 */
export const countCodePoints = (text: string): number => {
    let count = 0;
    for (const _ of text) {
        count++;
    }
    return count;
};

/**
 * 按东亚视觉列宽计算字符串显示宽度：
 * - 零宽组合/格式控制字符及 ASCII 控制字符计 0 列；
 * - 东亚宽字符与全角字符计 2 列；
 * - 其余可见字符计 1 列。
 */
export const getEastAsianDisplayWidth = (text: string): number => {
    let width = 0;
    for (const char of text) {
        const codePoint = char.codePointAt(0);
        if (
            codePoint === undefined ||
            codePoint <= 0x1f ||
            (codePoint >= 0x7f && codePoint <= 0x9f) ||
            ZERO_WIDTH_CHAR.test(char)
        ) {
            continue;
        }
        width += isEastAsianWide(codePoint) ? 2 : 1;
    }
    return width;
};
