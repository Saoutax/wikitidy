import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { runRuleTests } from '../../helpers/rule-tester.js';
import { blankAlt } from '../../../src/rules/lint/blank-alt.js';

runRuleTests(blankAlt, {
    valid: [
        '[[File:Example.png|alt=描述文本]]',
        '[[File:Example.png|thumb]]',
        // 受保护上下文保持原样。
        '<nowiki>[[File:Example.png|alt=]]</nowiki>',
        '<pre>[[File:Example.png|alt=]]</pre>',
        '<pre format="wikitext">[[File:Example.png|alt=]]</pre>',
        '<syntaxhighlight>[[File:Example.png|alt=]]</syntaxhighlight>',
        '<poem>[[File:Example.png|alt=]]</poem>',
        '<math>[[File:Example.png|alt=]]</math>',
        '<!-- [[File:Example.png|alt=]] -->',
    ],
    invalid: [{ input: '[[File:Example.png|alt=]]', output: '[[File:Example.png]]' }],
});

describe('lint/blank-alt default safety', () => {
    const sample = '[[File:Example.png|alt=]]';

    it('is disabled by default even when lint category and allowUnsafe are enabled', () => {
        expect(tidy(sample).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' } }).code).toBe(sample);
        expect(tidy(sample, { categories: { lint: 'on' }, allowUnsafe: true }).code).toBe(sample);
    });

    it('runs when explicitly enabled via rules override', () => {
        const result = tidy(sample, { rules: { 'lint/blank-alt': 'on' } });
        expect(result.code).toBe('[[File:Example.png]]');
        expect(result.changed).toBe(true);
    });
});
