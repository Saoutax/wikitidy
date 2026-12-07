import { runRuleTests } from '../../helpers/rule-tester.js';
import { inlineTablePipe } from '../../../src/rules/lint/inline-table-pipe.js';

runRuleTests(inlineTablePipe, {
    valid: [
        '{|\n| a || b\n|}',
        // 单个 `|` 仅提供 suggestions，不自动替换。
        '{|\n| a\nb | c\n|}',
        // 受保护上下文保持原样。
        '<nowiki>{|\n| a\nb || c\n|}</nowiki>',
        '<!-- {|\n| a\nb || c\n|} -->',
    ],
    invalid: [{ input: '{|\n| a\nb || c\n|}', output: '{|\n| a\nb \n| c\n|}' }],
});
