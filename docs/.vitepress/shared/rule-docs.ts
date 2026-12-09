import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    CATEGORY_ORDER,
    parseRuleFrontmatter,
    parseSimpleFrontmatter,
    type RuleCategory,
    type RuleDocMeta,
} from './rule-meta.js';

/** 仓库根目录绝对路径。 */
export const REPO_ROOT: string = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
);

/** 文档根目录（`docs/`）绝对路径。 */
export const DOCS_ROOT: string = path.join(REPO_ROOT, 'docs');

/** 规则文档目录（`docs/rules/`）绝对路径。 */
export const RULES_DOCS_DIR: string = path.join(DOCS_ROOT, 'rules');

/** 单条规则文档的磁盘路径与元数据。 */
export interface RuleDocEntry {
    readonly meta: RuleDocMeta;
    readonly filePath: string;
    readonly relativePath: string;
    readonly url: string;
}

const RULE_CATEGORIES: readonly RuleCategory[] = ['style', 'lint', 'hygiene'];

/** 扫描 `docs/rules/<category>/*.md`，按分类与规则 ID 排序返回全部规则文档条目。 */
export const loadRuleDocs = (): RuleDocEntry[] => {
    const entries: RuleDocEntry[] = [];

    for (const category of RULE_CATEGORIES) {
        const categoryDir = path.join(RULES_DOCS_DIR, category);
        if (!fs.existsSync(categoryDir)) {
            continue;
        }
        for (const dirent of fs.readdirSync(categoryDir, { withFileTypes: true })) {
            if (!dirent.isFile() || !dirent.name.endsWith('.md')) {
                continue;
            }
            const filePath = path.join(categoryDir, dirent.name);
            const raw = fs.readFileSync(filePath, 'utf8');
            const frontmatter = parseSimpleFrontmatter(raw);
            const meta = parseRuleFrontmatter(frontmatter);
            if (!meta) {
                continue;
            }
            entries.push({
                meta,
                filePath,
                relativePath: `rules/${category}/${dirent.name}`,
                url: `/rules/${meta.id}`,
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
