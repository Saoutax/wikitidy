import { describe, expect, it } from 'vitest';
import { tidy } from '../../../src/index.js';
import { listMarkerSpace } from '../../../src/rules/style/list-marker-space.js';
import { runRuleTests } from '../../helpers/rule-tester.js';

runRuleTests(listMarkerSpace, {
    valid: [
        '* 项目',
        '** 嵌套项目',
        '# 有序项目',
        '*# 混合项目',
        '; 术语 : 定义',
        ';;; 术语: 定义',
        ': 缩进文本',
        '*\n* 下一项',
        '#\n# 下一项',
        '<nowiki>*无空格</nowiki>',
        '<pre>*无空格</pre>',
        '<poem>\n*无空格\n</poem>',
        '<!-- *无空格 -->',
        '{{模板|*无空格}}',
        '{{模板|\n*无空格\n}}',
        {
            input: ';术语:定义\n:缩进',
            options: { includeDefinition: false },
        },
        { input: ';;;术语:定义', options: { includeDefinition: false } },
    ],
    invalid: [
        {
            input: '*项目',
            output: '* 项目',
        },
        // `;*` 混合标记末级为 ul，`includeDefinition: false` 时仍按列表标记规范化。
        {
            input: ';*混合定义',
            output: ';* 混合定义',
            options: { includeDefinition: false },
        },
        {
            input: '**   嵌套项目',
            output: '** 嵌套项目',
        },
        {
            input: '#\t有序项目',
            output: '# 有序项目',
        },
        {
            input: '*#  混合项目',
            output: '*# 混合项目',
        },
        {
            input: ':缩进文本',
            output: ': 缩进文本',
        },
        {
            input: ';术语:定义',
            output: '; 术语: 定义',
        },
        {
            input: ';;;术语:定义',
            output: ';;; 术语: 定义',
        },
        {
            input: ';;术语:定义\n;#;<!-- c -->术语:定义',
            output: ';; 术语: 定义\n;#; <!-- c -->术语: 定义',
        },
        {
            input: ';  术语 :   定义',
            output: '; 术语 : 定义',
        },
        // `dd` 后的 `list-range` 以非文本节点开头时通过 `insertAt(' ', 0)` 补单空格。
        {
            input: ';t:<b>d</b>',
            output: '; t: <b>d</b>',
        },
        {
            input: '*项目\n;术语:定义',
            output: '* 项目\n;术语:定义',
            options: { includeDefinition: false },
        },
        {
            input: ':*嵌套',
            output: ':* 嵌套',
            options: { includeDefinition: false },
        },
    ],
});

describe('style/list-marker-space options validation', () => {
    it('rejects invalid includeDefinition option', () => {
        expect(() =>
            tidy('*项目', {
                rules: {
                    'style/list-marker-space': [
                        'on',
                        { includeDefinition: 'yes' as unknown as boolean },
                    ],
                },
            }),
        ).toThrow(TypeError);
    });
});
