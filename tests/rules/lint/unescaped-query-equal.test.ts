import { runRuleTests } from '../../helpers/rule-tester.js';
import { unescapedQueryEqual } from '../../../src/rules/lint/unescaped-query-equal.js';

runRuleTests(unescapedQueryEqual, {
    valid: [
        '{{cite web|url=https://example.com?a=1}}',
        '{{cite web|https://example.com?a{{=}}1}}',
        '{{cite web|foo=bar}}',
        // 受保护上下文保持原样。
        '<nowiki>{{cite web|https://example.com?a=1}}</nowiki>',
        '<!-- {{cite web|https://example.com?a=1}} -->',
    ],
    invalid: [
        {
            input: '{{cite web|https://example.com?a=1}}',
            output: '{{cite web|https://example.com?a{{=}}1}}',
        },
    ],
});
