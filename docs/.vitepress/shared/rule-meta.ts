/** 规则分类。 */
export type RuleCategory = 'style' | 'lint' | 'hygiene';

/** 规则安全级别。 */
export type RuleSafety = 'safe' | 'unsafe';

/** 从规则文档中文键名 frontmatter 解析出的结构化元数据。 */
export interface RuleDocMeta {
    readonly id: string;
    readonly name: string;
    readonly category: RuleCategory;
    readonly safety: RuleSafety;
    readonly zeroConfigEnabled: boolean;
    readonly defaultEnabled: boolean;
    readonly supportsTidyAst: boolean;
}

/** 规则分类展示顺序列表（与 `scripts/sync-rule-docs.mjs` 保持一致）。 */
export const RULE_CATEGORIES: readonly RuleCategory[] = ['style', 'lint', 'hygiene'];

/** 规则分类展示顺序（与 `scripts/sync-rule-docs.mjs` 保持一致）。 */
export const CATEGORY_ORDER: Readonly<Record<RuleCategory, number>> = {
    style: 0,
    lint: 1,
    hygiene: 2,
};

/** 规则分类中文分组标题。 */
export const CATEGORY_GROUP_TITLES: Readonly<Record<RuleCategory, string>> = {
    style: '格式整理 (style)',
    lint: '语法修复 (lint)',
    hygiene: '冗余清理 (hygiene)',
};

const isRuleCategory = (value: unknown): value is RuleCategory =>
    value === 'style' || value === 'lint' || value === 'hygiene';

const isRuleSafety = (value: unknown): value is RuleSafety =>
    value === 'safe' || value === 'unsafe';

const parseYesNo = (value: unknown): boolean => value === '是' || value === true;

/** 从 frontmatter 对象中解析规则元数据；非规则页返回 `undefined`。 */
export const parseRuleFrontmatter = (
    frontmatter: Readonly<Record<string, unknown>>,
): RuleDocMeta | undefined => {
    const id = frontmatter['规则 ID'];
    const category = frontmatter['分类'];
    const safety = frontmatter['安全性'];

    if (typeof id !== 'string' || !isRuleCategory(category) || !isRuleSafety(safety)) {
        return undefined;
    }

    const slashIndex = id.indexOf('/');
    const name = slashIndex === -1 ? id : id.slice(slashIndex + 1);

    return {
        id,
        name,
        category,
        safety,
        zeroConfigEnabled: parseYesNo(frontmatter['零配置默认开启']),
        defaultEnabled: parseYesNo(frontmatter['所属分类启用时默认开启']),
        supportsTidyAst: parseYesNo(frontmatter['支持 tidyAst']),
    };
};

/** 从 VitePress Markdown `env` 中提取规则文档页对应的规则 ID；非规则页返回 `undefined`。 */
export const extractRuleIdFromEnv = (env: unknown): string | undefined => {
    if (typeof env !== 'object' || env === null) {
        return undefined;
    }
    const { relativePath } = env as { readonly relativePath?: unknown };
    if (typeof relativePath !== 'string') {
        return undefined;
    }
    const normalized = relativePath.replaceAll('\\', '/');
    return /^rules\/((?:style|lint|hygiene)\/[^/]+)\.md$/u.exec(normalized)?.[1];
};

/** 从原始 Markdown 文本开头的 frontmatter 块解析键值对（支持中文键名）。 */
export const parseSimpleFrontmatter = (markdown: string): Record<string, string> => {
    const normalized = markdown.replaceAll('\r\n', '\n');
    if (!normalized.startsWith('---\n')) {
        return {};
    }
    const endIdx = normalized.indexOf('\n---', 4);
    if (endIdx === -1) {
        return {};
    }

    const block = normalized.slice(4, endIdx);
    const result: Record<string, string> = {};
    for (const line of block.split('\n')) {
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) {
            continue;
        }
        const key = line.slice(0, colonIdx).trim();
        const rawValue = line.slice(colonIdx + 1).trim();
        if (key) {
            result[key] = rawValue.replaceAll(/^['"]|['"]$/gu, '');
        }
    }
    return result;
};
