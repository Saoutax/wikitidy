import type { RuleOptionsMap } from '../../../src/index.js';
import type { DocLocale } from '../shared/rule-meta.js';

export type ConfigurableRuleId = {
    [Id in keyof RuleOptionsMap]: string extends keyof RuleOptionsMap[Id] ? never : Id;
}[keyof RuleOptionsMap];

export type PlaygroundRuleOptions = Partial<Pick<RuleOptionsMap, ConfigurableRuleId>>;
export type EditableOptions = RuleOptionsMap[ConfigurableRuleId];
export type Localized = Readonly<Record<DocLocale, string>>;

interface FieldLabel {
    readonly label: Localized;
    readonly help?: Localized;
}

interface Choice<Value extends string | number | boolean = string | number | boolean> {
    readonly value: Value;
    readonly label: Localized;
}

type FieldFor<Value> = FieldLabel &
    (number extends Value
        ? { readonly kind: 'integer'; readonly min: number }
        : [Value] extends [string | number | boolean]
          ? {
                readonly kind: 'choice';
                readonly choices: ReadonlyArray<Choice<Extract<Value, Choice['value']>>>;
            }
          : [Value] extends [readonly string[]]
            ? { readonly kind: 'strings'; readonly separator?: boolean }
            : [Value] extends [ReadonlyArray<string | RegExp>]
              ? { readonly kind: 'matchers' }
              : { readonly kind: 'separator-map' });

export type OptionField = FieldLabel &
    (
        | { readonly kind: 'choice'; readonly choices: readonly Choice[] }
        | { readonly kind: 'integer'; readonly min: number }
        | { readonly kind: 'strings'; readonly separator?: boolean }
        | { readonly kind: 'matchers' }
        | { readonly kind: 'separator-map' }
    );

const local = (en: string, zh: string): Localized => ({ en, zh });
const choice = <const Value extends Choice['value']>(
    value: Value,
    en: string,
    zh: string,
): Choice<Value> => ({ value, label: local(en, zh) });

const booleanChoices = [choice(true, 'Yes', '是'), choice(false, 'No', '否')] as const;
const blankLineChoices = [choice(0, '0', '0'), choice(1, '1', '1')] as const;
const presetSpacing = local(
    'Leave blank to follow the selected layout preset.',
    '留空时使用所选排版预设的空格数。',
);
const includedTemplates = local('Included templates', '模板白名单');
const excludedTemplates = local('Excluded templates', '模板黑名单');

export const optionFields = {
    'hygiene/duplicate-template-arg': {
        mode: {
            kind: 'choice',
            label: local('Deduplication mode', '去重策略'),
            choices: [
                choice('identical', 'Identical values only', '仅全部值相同时'),
                choice('last', 'Always keep last', '始终保留最后一项'),
            ],
        },
    },
    'style/heading-blank-lines': {
        before: {
            kind: 'choice',
            label: local('Blank lines before', '标题前空行数'),
            choices: blankLineChoices,
        },
        after: {
            kind: 'choice',
            label: local('Blank lines after', '标题后空行数'),
            choices: blankLineChoices,
        },
        allowConsecutive: {
            kind: 'choice',
            label: local('Keep adjacent headings together', '豁免相邻标题'),
            choices: booleanChoices,
        },
    },
    'style/heading-space': {
        spacing: {
            kind: 'choice',
            label: local('Spaces inside heading markers', '标题标记内侧空格'),
            choices: [choice('always', 'Always', '保留空格'), choice('never', 'Never', '去掉空格')],
        },
    },
    'style/list-marker-space': {
        includeDefinition: {
            kind: 'choice',
            label: local('Include definition lists and indentation', '包含定义列表与缩进'),
            choices: booleanChoices,
        },
    },
    'style/max-blank-lines': {
        max: {
            kind: 'integer',
            min: 1,
            label: local('Maximum blank lines', '最大连续空行数'),
            help: local(
                'Defaults to 1. Collapsing blank lines can reduce rendered spacing.',
                '默认为 1。折叠空行可能减少渲染后的段落间距。',
            ),
        },
    },
    'style/template-layout': {
        minParams: {
            kind: 'integer',
            label: local('Minimum parameter count', '最少参数数'),
            min: 1,
        },
        style: {
            kind: 'choice',
            label: local('Layout preset', '排版预设'),
            choices: [
                choice('spaced', 'Spaced', '留空格'),
                choice('aligned', 'Aligned', '对齐'),
                choice('compact', 'Compact', '紧凑'),
            ],
        },
        keyWidthMode: {
            kind: 'choice',
            label: local('Key width for alignment', '对齐时的键名宽度'),
            choices: [
                choice('east-asian', 'East Asian display width', '东亚字符显示宽度'),
                choice('code-point', 'Unicode code point count', 'Unicode 码位数'),
            ],
        },
        allowAnonymous: {
            kind: 'choice',
            label: local('Allow anonymous parameters', '允许匿名参数'),
            choices: booleanChoices,
        },
        pipeIndent: {
            kind: 'integer',
            label: local('Base indent before the pipe', '管道符前基础缩进空格数'),
            min: 0,
        },
        nestedIndent: {
            kind: 'integer',
            label: local('Extra spaces per nesting level', '每层嵌套增加的缩进空格数'),
            min: 0,
        },
        spaceAfterPipe: {
            kind: 'choice',
            label: local('Space after the pipe', '管道符后留空格'),
            choices: booleanChoices,
        },
        spaceBeforeSeparator: {
            kind: 'integer',
            label: local('Spaces before the separator', '分隔符前空格数'),
            help: presetSpacing,
            min: 0,
        },
        spaceAfterSeparator: {
            kind: 'integer',
            label: local('Spaces after the separator', '分隔符后空格数'),
            help: presetSpacing,
            min: 0,
        },
        trailingSpaceOnEmptyValue: {
            kind: 'choice',
            label: local('Keep trailing spaces for empty values', '空值保留尾随空格'),
            choices: booleanChoices,
        },
        closingNewline: {
            kind: 'choice',
            label: local('Closing braces on their own line', '结束花括号独占一行'),
            choices: booleanChoices,
        },
        include: { kind: 'matchers', label: includedTemplates },
        exclude: { kind: 'matchers', label: excludedTemplates },
        customSeparators: {
            kind: 'strings',
            label: local('Additional separators', '额外分隔符'),
            separator: true,
        },
        templateCustomSeparators: {
            kind: 'separator-map',
            label: local('Separators by template', '按模板覆写分隔符'),
            help: local(
                'Leave a template’s separator list empty to disable additional separators for it.',
                '模板的分隔符列表为空时，对该模板禁用额外分隔符。',
            ),
        },
    },
    'style/template-name': {
        firstLetter: {
            kind: 'choice',
            label: local('First letter', '首字母'),
            choices: [
                choice('upper', 'Uppercase', '大写'),
                choice('lower', 'Lowercase', '小写'),
                choice('preserve', 'Preserve', '保留原样'),
            ],
        },
        separator: {
            kind: 'choice',
            label: local('Name separator', '名称分隔符'),
            choices: [
                choice('space', 'Space', '空格'),
                choice('underscore', 'Underscore', '下划线'),
                choice('preserve', 'Preserve', '保留原样'),
            ],
        },
        collapseSpaces: {
            kind: 'choice',
            label: local('Collapse consecutive separators', '折叠连续分隔符'),
            choices: booleanChoices,
        },
        trim: {
            kind: 'choice',
            label: local('Trim outer whitespace and underscores', '修剪两端空白与下划线'),
            choices: booleanChoices,
        },
        include: { kind: 'matchers', label: includedTemplates },
        exclude: { kind: 'matchers', label: excludedTemplates },
    },
    'style/trailing-categories': {
        categoryStyle: {
            kind: 'choice',
            label: local('Category layout', '分类排版'),
            choices: [
                choice('multiline', 'One per line', '每行一条'),
                choice('inline', 'On one line', '同一行'),
            ],
        },
        langlinkPrefixes: {
            kind: 'strings',
            label: local('Interlanguage link prefixes', '跨语言链接前缀'),
        },
        blankLines: {
            kind: 'choice',
            label: local('Blank lines between blocks', '区块之间的空行数'),
            choices: blankLineChoices,
        },
    },
    'style/void-tag-style': {
        style: {
            kind: 'choice',
            label: local('Empty element style', '空元素写法'),
            choices: [
                choice('html5', 'HTML5 (<br>)', 'HTML5（<br>）'),
                choice('xhtml', 'XHTML (<br />)', 'XHTML（<br />）'),
            ],
        },
    },
} as const satisfies {
    readonly [Id in ConfigurableRuleId]: {
        readonly [Key in keyof RuleOptionsMap[Id]]-?: FieldFor<
            NonNullable<RuleOptionsMap[Id][Key]>
        >;
    };
};

export const hasOptionFields = (id: string): id is ConfigurableRuleId =>
    Object.hasOwn(optionFields, id);
