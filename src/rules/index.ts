import type { RuleIdOf, RuleOptionsOf } from '../core/define-rule.js';
import { duplicateCategory } from './hygiene/duplicate-category.js';
import { duplicateImageOption } from './hygiene/duplicate-image-option.js';
import { duplicateTemplateArg } from './hygiene/duplicate-template-arg.js';
import { redundantHeadingBold } from './hygiene/redundant-heading-bold.js';
import { redundantLinkPipe } from './hygiene/redundant-link-pipe.js';
import { redundantTemplatePrefix } from './hygiene/redundant-template-prefix.js';
import { blankAlt } from './lint/blank-alt.js';
import { charinsertWhitespace } from './lint/charinsert-whitespace.js';
import { closingVoidTag } from './lint/closing-void-tag.js';
import { duplicateAttribute } from './lint/duplicate-attribute.js';
import { inlineTablePipe } from './lint/inline-table-pipe.js';
import { invalidConversionFlag } from './lint/invalid-conversion-flag.js';
import { invalidImageParameter } from './lint/invalid-image-parameter.js';
import { invalidSelfClosingTag } from './lint/invalid-self-closing-tag.js';
import { misplacedSelfClosingTag } from './lint/misplaced-self-closing-tag.js';
import { redirectLinkText } from './lint/redirect-link-text.js';
import { selfClosingEndTag } from './lint/self-closing-end-tag.js';
import { unbalancedHeadingQuote } from './lint/unbalanced-heading-quote.js';
import { unescapedQueryEqual } from './lint/unescaped-query-equal.js';
import { unnecessaryUrlEncoding } from './lint/unnecessary-url-encoding.js';
import { uselessFragment } from './lint/useless-fragment.js';
import { wikilinkInExtlink } from './lint/wikilink-in-extlink.js';
import { behaviorSwitch } from './style/behavior-switch.js';
import { extlinkSpace } from './style/extlink-space.js';
import { headingBlankLines } from './style/heading-blank-lines.js';
import { headingSpace } from './style/heading-space.js';
import { listMarkerSpace } from './style/list-marker-space.js';
import { maxBlankLines } from './style/max-blank-lines.js';
import { redirectSyntax } from './style/redirect-syntax.js';
import { templateLayout } from './style/template-layout.js';
import { templateName } from './style/template-name.js';
import { trailingCategories } from './style/trailing-categories.js';
import { trailingWhitespace } from './style/trailing-whitespace.js';
import { voidTagStyle } from './style/void-tag-style.js';

/**
 * 内置规则统一注册表。
 *
 * 实际执行顺序由引擎依据 `meta.phase`、`meta.order` 与 `meta.id` 自动排序决定，
 * 因此此处只需保证完整收录所有内置规则，无需手动维护顺序。
 */
export const rules = [
    blankAlt,
    charinsertWhitespace,
    closingVoidTag,
    duplicateAttribute,
    inlineTablePipe,
    invalidConversionFlag,
    invalidImageParameter,
    invalidSelfClosingTag,
    misplacedSelfClosingTag,
    redirectLinkText,
    selfClosingEndTag,
    unbalancedHeadingQuote,
    unescapedQueryEqual,
    unnecessaryUrlEncoding,
    uselessFragment,
    wikilinkInExtlink,
    duplicateCategory,
    duplicateImageOption,
    duplicateTemplateArg,
    redundantHeadingBold,
    redundantLinkPipe,
    redundantTemplatePrefix,
    behaviorSwitch,
    extlinkSpace,
    headingBlankLines,
    headingSpace,
    listMarkerSpace,
    maxBlankLines,
    redirectSyntax,
    templateLayout,
    templateName,
    trailingCategories,
    trailingWhitespace,
    voidTagStyle,
] as const;

/**
 * 所有已注册内置规则的 ID 与参数类型映射表。
 *
 * 自动从 `rules` 元组推导，用于为 `TidyOptions["rules"]` 提供精确的键名与选项自动补全。
 */
export type RuleOptionsMap = {
    [R in (typeof rules)[number] as RuleIdOf<R>]: RuleOptionsOf<R>;
};
