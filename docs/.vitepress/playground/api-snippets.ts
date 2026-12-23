import type { TidyOptions } from '../../../src/index.js';

interface CodeToken {
    readonly text: string;
    readonly kind?: 'keyword' | 'string' | 'number' | 'property' | 'function';
}

interface Snippet {
    readonly code: string;
    readonly tokens: readonly CodeToken[];
}

const quoteString = (value: string): string =>
    `'${JSON.stringify(value).slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'")}'`;

const formatKey = (key: string): string => {
    if (key === '__proto__') {
        // 对象字面量中的同名普通属性会设置原型，计算属性才能保留该模板名。
        return `[${quoteString(key)}]`;
    }
    return /^[A-Za-z_$][\w$]*$/u.test(key) ? key : quoteString(key);
};

const formatValue = (value: unknown, indent: string): CodeToken[] => {
    if (value instanceof RegExp) {
        return [
            { text: 'new', kind: 'keyword' },
            { text: ' ' },
            { text: 'RegExp', kind: 'function' },
            { text: '(' },
            { text: quoteString(value.source), kind: 'string' },
            { text: ', ' },
            { text: quoteString(value.flags), kind: 'string' },
            { text: ')' },
        ];
    }
    if (Array.isArray(value)) {
        const tokens: CodeToken[] = [{ text: '[' }];
        for (const [index, item] of value.entries()) {
            if (index > 0) {
                tokens.push({ text: ', ' });
            }
            tokens.push(...formatValue(item, indent));
        }
        tokens.push({ text: ']' });
        return tokens;
    }
    if (typeof value === 'object' && value !== null) {
        const entries = Object.entries(value);
        if (entries.length === 0) {
            return [{ text: '{}' }];
        }
        const nested = `${indent}    `;
        const tokens: CodeToken[] = [{ text: '{\n' }];
        for (const [key, item] of entries) {
            tokens.push(
                { text: nested },
                { text: formatKey(key), kind: 'property' },
                { text: ': ' },
                ...formatValue(item, nested),
                { text: ',\n' },
            );
        }
        tokens.push({ text: `${indent}}` });
        return tokens;
    }
    if (typeof value === 'string') {
        return [{ text: quoteString(value), kind: 'string' }];
    }
    return [
        {
            text: JSON.stringify(value) ?? 'undefined',
            kind: typeof value === 'number' ? 'number' : 'keyword',
        },
    ];
};

const snippet = (tokens: readonly CodeToken[]): Snippet => ({
    code: tokens.map(({ text }) => text).join(''),
    tokens,
});

/** 生成可直接作为 API 参数的配置对象，以及使用同一对象的调用示例。 */
export const getPlaygroundSnippets = (
    options: Omit<TidyOptions, 'parserConfig'>,
): Readonly<Record<'call' | 'config', Snippet>> => {
    const [, ...ruleOptions] = formatValue(options, '');
    const config: CodeToken[] = [
        { text: '{\n    ' },
        { text: 'parserConfig', kind: 'property' },
        { text: ': Parser.' },
        { text: 'getConfig', kind: 'function' },
        { text: '(),\n' },
        ...(ruleOptions.length > 0 ? ruleOptions : [{ text: '}' }]),
    ];
    const parserImport: CodeToken[] = [
        { text: 'import', kind: 'keyword' },
        { text: ' Parser ' },
        { text: 'from', kind: 'keyword' },
        { text: ' ' },
        { text: "'wikiparser-node'", kind: 'string' },
        { text: ';\n' },
    ];
    return {
        call: snippet([
            ...parserImport,
            { text: 'import', kind: 'keyword' },
            { text: ' { tidy } ' },
            { text: 'from', kind: 'keyword' },
            { text: ' ' },
            { text: "'wikitidy'", kind: 'string' },
            { text: ';\n\n' },
            { text: 'const', kind: 'keyword' },
            { text: ' { code } = ' },
            { text: 'tidy', kind: 'function' },
            { text: '(wikitext, ' },
            ...config,
            { text: ');' },
        ]),
        config: snippet(config),
    };
};
