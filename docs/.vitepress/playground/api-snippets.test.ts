import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { tidy, type TidyOptions } from '../../../src/index.js';
import { loadRuleDocs } from '../shared/rule-docs.js';
import { getPlaygroundSnippets } from './api-snippets.js';
import { getDefaultRuleIds, getPlaygroundOptions } from './rules.js';
import { runPlayground } from './run.js';

const readConfig = (config: string): TidyOptions =>
    runInNewContext(`(${config})`, { Parser }) as TidyOptions;

describe('试用页 API 示例', () => {
    it('导出连续空行上限并与预览一致', () => {
        const input = 'A\n\n\n\nB';
        const ruleIds = ['style/max-blank-lines'];
        expect(getDefaultRuleIds(loadRuleDocs('en').map(({ meta }) => meta))).not.toContain(
            ruleIds[0],
        );
        for (const max of [undefined, 2]) {
            const ruleOptions = max === undefined ? {} : { 'style/max-blank-lines': { max } };
            const preview = runPlayground({ input, ruleIds, ruleOptions });
            expect(preview.code).toBe(max === undefined ? 'A\n\nB' : 'A\n\n\nB');
            const options = getPlaygroundOptions(ruleIds, ruleOptions);
            const exported = readConfig(getPlaygroundSnippets(options).config.code);
            expect(exported).toEqual({ ...options, parserConfig: Parser.getConfig() });
            expect(tidy(input, exported)).toEqual(preview);
        }
    });

    it('导出重复模板参数模式并与预览一致', () => {
        const input = '{{T|a=A|a=}}';
        const ruleIds = ['hygiene/duplicate-template-arg'];
        const ruleOptions = { 'hygiene/duplicate-template-arg': { mode: 'last' as const } };
        expect(runPlayground({ input, ruleIds }).code).toBe(input);
        const preview = runPlayground({ input, ruleIds, ruleOptions });
        expect(preview.code).toBe('{{T|a=}}');
        const { config } = getPlaygroundSnippets(getPlaygroundOptions(ruleIds, ruleOptions));
        expect(tidy(input, readConfig(config.code))).toEqual(preview);
    });

    it('导出默认选择与全部取消时的 API 配置', () => {
        const defaults = getDefaultRuleIds(loadRuleDocs('en').map(({ meta }) => meta));
        const input = '==Title==\n*Item  ';
        for (const ruleIds of [defaults, []]) {
            const options = getPlaygroundOptions(ruleIds);
            const snippets = getPlaygroundSnippets(options);
            const preview = runPlayground({ input, ruleIds });
            expect(readConfig(snippets.config.code)).toEqual({
                ...options,
                parserConfig: Parser.getConfig(),
            });
            expect(tidy(input, readConfig(snippets.config.code))).toEqual(preview);
            expect(snippets.call.code).toContain("import { tidy } from 'wikitidy';\n");
            expect(snippets.call.tokens).toContainEqual({ text: 'tidy', kind: 'function' });
            const call = snippets.call.code
                .replace("import Parser from 'wikiparser-node';\n", '')
                .replace("import { tidy } from 'wikitidy';\n", '');
            expect(runInNewContext(`${call}\ncode;`, { Parser, tidy, wikitext: input })).toBe(
                preview.code,
            );
        }
        expect(getPlaygroundSnippets(getPlaygroundOptions(defaults)).config.code).toContain(
            "'style/heading-space': 'on'",
        );
    });

    it('保留正则、false、0、空列表及需转义的模板名，并只导出已勾选规则', () => {
        const input = '{{GlobalTpl|a::1|b=2}}\n{{BlockedTpl|a::1|b=2}}';
        const ruleIds = ['style/template-layout'];
        const ruleOptions = {
            'style/template-layout': {
                minParams: 2,
                spaceAfterSeparator: 0,
                closingNewline: false,
                include: [/Tpl$|Template\/'"\\Name/iu],
                customSeparators: ['::'],
                templateCustomSeparators: {
                    BlockedTpl: [],
                    'Quote\'"\\Name': ['->'],
                    ['__proto__']: [],
                },
            },
            'style/heading-space': { spacing: 'never' as const },
        };
        const expected = getPlaygroundOptions(ruleIds, ruleOptions);
        const { config } = getPlaygroundSnippets(expected);
        const exported = readConfig(config.code);
        expect(config.tokens).toContainEqual({ text: 'RegExp', kind: 'function' });
        expect(config.tokens).toContainEqual({ text: "'iu'", kind: 'string' });
        expect(config.tokens).toContainEqual({ text: '0', kind: 'number' });
        expect(exported).toEqual({ ...expected, parserConfig: Parser.getConfig() });
        expect(Object.keys(exported.rules ?? {})).toEqual(ruleIds);
        expect(tidy(input, exported)).toEqual(runPlayground({ input, ruleIds, ruleOptions }));
    });
});
