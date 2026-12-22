import fs from 'node:fs';
import path from 'node:path';
import { splitFrontmatter } from './markdown-frontmatter.mjs';
import {
    CATEGORY_ORDER,
    type DocLocale,
    getLocalePrefix,
    parseRuleFrontmatter,
    parseSimpleFrontmatter,
    RULE_CATEGORIES,
    type RuleDocMeta,
} from './rule-meta.js';

/** 仓库根目录绝对路径。 */
export const REPO_ROOT: string = path.resolve(import.meta.dirname, '..', '..', '..');

/** 文档根目录（`docs/`）绝对路径。 */
export const DOCS_ROOT: string = path.join(REPO_ROOT, 'docs');

/** 获取指定语言的规则文档目录绝对路径。 */
export const getRulesDocsDir = (locale: DocLocale = 'en'): string =>
    locale === 'zh' ? path.join(DOCS_ROOT, 'zh', 'rules') : path.join(DOCS_ROOT, 'rules');

/** 单条规则文档的磁盘路径与元数据。 */
export interface RuleDocEntry {
    readonly meta: RuleDocMeta;
    readonly filePath: string;
    readonly relativePath: string;
    readonly url: string;
}

/** 扫描指定语言规则目录下 `<category>/*.md`，按分类与规则 ID 排序返回全部规则文档条目。 */
export const loadRuleDocs = (locale: DocLocale = 'en'): RuleDocEntry[] => {
    const entries: RuleDocEntry[] = [];
    const rulesDir = getRulesDocsDir(locale);
    const prefix = getLocalePrefix(locale);
    const relPrefix = locale === 'zh' ? 'zh/rules' : 'rules';

    for (const category of RULE_CATEGORIES) {
        const categoryDir = path.join(rulesDir, category);
        if (!fs.existsSync(categoryDir)) {
            continue;
        }
        for (const dirent of fs.readdirSync(categoryDir, { withFileTypes: true })) {
            if (!dirent.isFile() || !dirent.name.endsWith('.md')) {
                continue;
            }
            const filePath = path.join(categoryDir, dirent.name);
            const raw = fs.readFileSync(filePath, 'utf8');
            const frontmatter = parseSimpleFrontmatter(splitFrontmatter(raw).frontmatter);
            const meta = parseRuleFrontmatter(frontmatter);
            if (!meta) {
                continue;
            }
            entries.push({
                meta,
                filePath,
                relativePath: `${relPrefix}/${category}/${dirent.name}`,
                url: `${prefix}/rules/${meta.id}`,
            });
        }
    }

    return entries.toSorted((a, b) => {
        const byCategory = CATEGORY_ORDER[a.meta.category] - CATEGORY_ORDER[b.meta.category];
        if (byCategory !== 0) {
            return byCategory;
        }
        return a.meta.id < b.meta.id ? -1 : a.meta.id > b.meta.id ? 1 : 0;
    });
};
