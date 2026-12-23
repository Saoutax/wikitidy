import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import {
    createTidier,
    type DuplicateTemplateArgMode,
    type DuplicateTemplateArgOptions,
    tidy,
    tidyAst,
    type TidyOptions,
} from '../../../src/index.js';
import { duplicateTemplateArg } from '../../../src/rules/hygiene/duplicate-template-arg.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

const id = 'hygiene/duplicate-template-arg';
const last = { mode: 'last' } as const;
const tags = ['nowiki', 'pre', 'syntaxhighlight', 'poem', 'math'];

runRuleTests(duplicateTemplateArg, {
    valid: [
        '{{T|a=A|b=A}}',
        '{{T|a=A|a=B|a=A}}',
        '{{T|a=A|a= A}}',
        '{{T|a=A |a=A}}',
        '{{T|a=A|a=A\n}}',
        '{{T|a=A|a=}}',
        '{{T|a=A|A=A}}',
        '{{T|=A|=A}}',
        '{{T|{{k}}=A|{{k}}=A}}',
        '{{T|{{{k}}}=A|{{{k}}}=A}}',
        '{{T|1=A|A|1=A}}',
        '{{T|a=<!--x-->A|a=<!--x-->A}}',
        '{{#if:x|a=A|a=A}}',
        '{{#invoke:Module|f|a=A|a=A}}',
        '{{subst:T|a=A|a=A}}',
        '{{SAFESUBST:T|a=A|a=A}}',
        '<!--{{T|a=A|a=A}}-->',
        ...tags.map(tag => `<${tag}>{{T|a=A|a=A}}</${tag}>`),
        ...tags.map(tag => ({ input: `{{T|a=A|a=<${tag}>x</${tag}>|a=B}}`, options: last })),
        ...[
            '{{T|a=A|a=<!--keep-->B|a=C}}',
            '{{T|a<!--keep-->=A|a=B}}',
            '{{T|a={{U|v=<!--keep-->}}|a=B}}',
            '{{T|{{k}}=A|{{k}}=B}}',
            '{{T|X|1=A|1=B}}',
            '{{T|1=A|1=B|X}}',
            '{{subst:T|a=A|a=B}}',
            '{{safesubst:T|a=A|a=B}}',
        ].map(input => ({ input, options: last })),
    ],
    invalid: [
        { input: '{{T|name=A|name=A}}', output: '{{T|name=A}}' },
        { input: '{{T|a=|a=}}', output: '{{T|a=}}', options: { mode: 'identical' } },
        { input: '{{T|name=A|name=B}}', output: '{{T|name=B}}', options: last },
        { input: '{{T|name=A|name=}}', output: '{{T|name=}}', options: last },
        { input: '{{T|a=A|a=B|a=A}}', output: '{{T|a=A}}', options: last },
        { input: '{{T|a=A|b=1|a=B|b=1|a=A}}', output: '{{T|a=A|a=B|b=1|a=A}}' },
        { input: '{{T\n| a =X\n| b = y \n|a=X\n}}', output: '{{T\n| b = y \n|a=X\n}}' },
        {
            input: '{{T|1=A|X|1=B|2=A|2=B|a=1|a=2}}',
            output: '{{T|1=A|X|1=B|2=B|a=2}}',
            options: last,
        },
        {
            input: '{{T|a=A|a=<!--keep--><nowiki>B</nowiki>}}',
            output: '{{T|a=<!--keep--><nowiki>B</nowiki>}}',
            options: last,
        },
        {
            input: '{{T|a=A|a=<!--x-->|a=B|b=X|b=Y}}',
            output: '{{T|a=A|a=<!--x-->|a=B|b=Y}}',
            options: last,
        },
        { input: '{{T|x={{U|a=1|a=1}}|x={{U|a=1}}}}', output: '{{T|x={{U|a=1}}}}' },
    ],
});

describe(id, () => {
    const input = '{{T|a=A|a=A}}';
    it('仅显式启用，默认比较源码', () => {
        expect(tidy(input).changed).toBe(false);
        expect(tidy(input, { categories: { hygiene: 'on' }, allowUnsafe: true }).changed).toBe(
            false,
        );
        const options: TidyOptions = { parserConfig: Parser.getConfig(), rules: { [id]: 'on' } };
        expect(tidy(input, options).code).toBe('{{T|a=A}}');
        expect(tidy('{{T|a=A|a=B}}', options).changed).toBe(false);
    });

    it('复用配置并原地整理已有语法树', () => {
        const mode: DuplicateTemplateArgMode = 'last';
        const settings: DuplicateTemplateArgOptions = { mode };
        const options: TidyOptions = {
            parserConfig: Parser.getConfig(),
            rules: { [id]: ['on', settings] },
        };
        const tidier = createTidier(options);
        const root = Parser.parse('{{T|a=A|a=}}');
        expect(tidier.tidy(root.toString()).code).toBe('{{T|a=}}');
        expect(tidyAst(root, options).appliedRules).toEqual([id]);
        expect(root.toString()).toBe('{{T|a=}}');
        expect(tidier.tidyAst(root)).toEqual({
            code: '{{T|a=}}',
            changed: false,
            appliedRules: [],
            warnings: [],
        });
    });

    it.each(['first', '', null, 1, false])('拒绝非法模式 %j', mode => {
        const options: TidyOptions = {
            rules: { [id]: ['on', { mode: mode as DuplicateTemplateArgMode }] },
        };
        expect(() => createTidier(options)).toThrow(TypeError);
        expect(() => tidy(input, options)).toThrow(/mode.*duplicate-template-arg/u);
    });
});
