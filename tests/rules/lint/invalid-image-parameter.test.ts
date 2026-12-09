import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { invalidImageParameter } from '../../../src/rules/lint/invalid-image-parameter.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(invalidImageParameter, {
    valid: [
        '[[File:Example.png|thumb|100px]]',
        '<gallery>\nFile:Example.png|图注\n</gallery>',
        // 受保护上下文保持原样。
        '<nowiki>[[File:Example.png|frame|100px]]</nowiki>',
        '<pre>[[File:Example.png|frame|100px]]</pre>',
        '<pre format="wikitext">[[File:Example.png|frame|100px]]</pre>',
        '<syntaxhighlight>[[File:Example.png|frame|100px]]</syntaxhighlight>',
        '<poem>[[File:Example.png|frame|100px]]</poem>',
        '<math>[[File:Example.png|frame|100px]]</math>',
        '<!-- [[File:Example.png|frame|100px]] -->',
    ],
    invalid: [
        { input: '[[File:Example.png|frame|100px]]', output: '[[File:Example.png|frame]]' },
        {
            input: '<gallery>\nFile:Example.png|100px\n</gallery>',
            output: '<gallery>\nFile:Example.png\n</gallery>',
        },
    ],
});

describe('lint/invalid-image-parameter default safety', () => {
    const sample = '[[File:Example.png|frame|100px]]';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'lint/invalid-image-parameter': 'on' } });
        expect(result.code).toBe('[[File:Example.png|frame]]');
        expect(result.changed).toBe(true);
    });
});
