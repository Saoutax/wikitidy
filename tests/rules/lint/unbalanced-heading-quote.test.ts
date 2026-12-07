import { runRuleTests } from '../../helpers/rule-tester.js';
import { unbalancedHeadingQuote } from '../../../src/rules/lint/unbalanced-heading-quote.js';

runRuleTests(unbalancedHeadingQuote, {
    valid: [
        "== ''Title'' ==",
        "== '''Title''' ==",
        // 引号后仍有文本或存在多组引号时，上游仅提供 suggestions 而不提供 fix。
        "== '' Title ==",
        // 受保护上下文保持原样。
        "<nowiki>== Title '' ==</nowiki>",
        "<!-- == Title '' == -->",
    ],
    invalid: [
        { input: "== Title '' ==", output: '== Title  ==' },
        { input: "== Title ''' ==", output: '== Title  ==' },
    ],
});
