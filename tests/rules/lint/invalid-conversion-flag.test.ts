import { runRuleTests } from '../../helpers/rule-tester.js';
import { invalidConversionFlag } from '../../../src/rules/lint/invalid-conversion-flag.js';

runRuleTests(invalidConversionFlag, {
    valid: [
        '-{H|foo}-',
        '-{zh-hans:甲;zh-hant:乙}-',
        // 完全未知的标志仅提供 suggestions，应保持原样。
        '-{x|foo}-',
        // 受保护上下文保持原样。
        '<nowiki>-{h|foo}-</nowiki>',
        '<!-- -{h|foo}- -->',
    ],
    invalid: [
        { input: '-{h|foo}-', output: '-{H|foo}-' },
        { input: '-{a|foo}-', output: '-{A|foo}-' },
    ],
});
