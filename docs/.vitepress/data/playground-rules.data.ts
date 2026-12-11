import { defineLoader } from 'vitepress';
import { isSupportedRule } from '../playground/rules.js';
import type { PlaygroundRuleId } from '../playground/rules.js';
import { loadRuleDocs } from '../shared/rule-docs.js';
import type { DocLocale, RuleDocMeta } from '../shared/rule-meta.js';

interface PlaygroundRule extends RuleDocMeta {
    readonly label: string;
}

declare const data: Readonly<Record<DocLocale, readonly PlaygroundRule[]>>;
export { data };

const CHINESE_LABELS = {
    'style/behavior-switch': '状态开关写法',
    'style/extlink-space': '外部链接空格',
    'style/heading-blank-lines': '标题前后空行',
    'style/heading-space': '标题等号内侧空格',
    'style/list-marker-space': '列表标记后的空格',
    'style/redirect-syntax': '重定向语法',
    'style/template-layout': '模板参数排版',
    'style/template-name': '模板名称写法',
    'style/trailing-categories': '文末分类排版',
    'style/trailing-whitespace': '行尾空白',
    'style/void-tag-style': 'HTML 空元素写法',
    'lint/blank-alt': '空的替代文本参数',
    'lint/charinsert-whitespace': '字符插入标签空白',
    'lint/closing-void-tag': '闭合写法的空元素标签',
    'lint/duplicate-attribute': '重复标签属性',
    'lint/inline-table-pipe': '跨行表格中的管道符',
    'lint/invalid-conversion-flag': '无效语言转换标志',
    'lint/invalid-image-parameter': '无效图片参数',
    'lint/invalid-self-closing-tag': '非法自闭合标签',
    'lint/misplaced-self-closing-tag': '误写为自闭合的标签',
    'lint/redirect-link-text': '重定向链接显示文本',
    'lint/self-closing-end-tag': '带自闭合斜杠的结束标签',
    'lint/unbalanced-heading-quote': '标题中未闭合的引号',
    'lint/unescaped-query-equal': '网址查询中未转义的等号',
    'lint/unnecessary-url-encoding': '多余的网址百分号编码',
    'lint/useless-fragment': '无效链接锚点',
    'lint/wikilink-in-extlink': '外部链接内嵌内部链接',
    'hygiene/duplicate-category': '重复分类',
    'hygiene/duplicate-image-option': '重复图片选项',
    'hygiene/redundant-heading-bold': '标题中的冗余加粗',
    'hygiene/redundant-link-pipe': '内部链接的冗余管道符',
    'hygiene/redundant-template-prefix': '冗余模板命名空间前缀',
} satisfies Record<PlaygroundRuleId, string>;

const loadRules = (locale: DocLocale): PlaygroundRule[] =>
    loadRuleDocs(locale).map(({ meta }) => ({
        ...meta,
        label: locale === 'zh' && isSupportedRule(meta.id) ? CHINESE_LABELS[meta.id] : meta.name,
    }));

export default defineLoader({
    watch: ['../../rules/**/*.md', '../../zh/rules/**/*.md'],
    load: () => ({ en: loadRules('en'), zh: loadRules('zh') }),
});
