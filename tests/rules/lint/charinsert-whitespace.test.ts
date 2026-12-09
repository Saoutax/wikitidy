import { runRuleTests } from '../../helpers/rule-tester.js';
import { charinsertWhitespace } from '../../../src/rules/lint/charinsert-whitespace.js';

runRuleTests(charinsertWhitespace, {
    valid: [
        '<charinsert>a b</charinsert>',
        '<charinsert>\na\nb\n</charinsert>',
        // 受保护上下文保持原样。
        '<nowiki><charinsert>\n  a  \n  b  \n</charinsert></nowiki>',
        '<pre><charinsert>\n  a  \n  b  \n</charinsert></pre>',
        '<syntaxhighlight><charinsert>\n  a  \n  b  \n</charinsert></syntaxhighlight>',
        '<poem><charinsert>\n  a  \n  b  \n</charinsert></poem>',
        '<math><charinsert>\n  a  \n  b  \n</charinsert></math>',
        '<!-- <charinsert>\n  a  \n  b  \n</charinsert> -->',
    ],
    invalid: [
        {
            input: '<charinsert>\n  a  \n  b  \n</charinsert>',
            output: '<charinsert>\n  a\nb  \n</charinsert>',
        },
    ],
});
