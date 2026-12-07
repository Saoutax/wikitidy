import { runRuleTests } from '../../helpers/rule-tester.js';
import { redirectLinkText } from '../../../src/rules/lint/redirect-link-text.js';

runRuleTests(redirectLinkText, {
    valid: [
        '#REDIRECT [[Target]]',
        // 普通内部链接的显示文本有效，不应移除。
        '[[Target|Display]]',
        // 受保护上下文保持原样。
        '<nowiki>#REDIRECT [[Target|Display]]</nowiki>',
        '<pre>#REDIRECT [[Target|Display]]</pre>',
        '<syntaxhighlight>#REDIRECT [[Target|Display]]</syntaxhighlight>',
        '<poem>#REDIRECT [[Target|Display]]</poem>',
        '<math>#REDIRECT [[Target|Display]]</math>',
        '<!-- #REDIRECT [[Target|Display]] -->',
    ],
    invalid: [{ input: '#REDIRECT [[Target|Display]]', output: '#REDIRECT [[Target]]' }],
});
