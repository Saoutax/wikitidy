import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'oxfmt';
import { createServer } from 'vite';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OXFMTRC_PATH = path.join(ROOT_DIR, '.oxfmtrc.json');

const TABLE_START_MARKER = '<!-- rules-table:start -->';
const TABLE_END_MARKER = '<!-- rules-table:end -->';

const CATEGORY_ORDER = { style: 0, lint: 1, hygiene: 2 };

const DOC_LOCALES = [
    {
        code: 'en',
        rulesDir: path.join(ROOT_DIR, 'docs', 'rules'),
        indexPath: path.join(ROOT_DIR, 'docs', 'rules', 'README.md'),
        summaryHeading: '## Rule Details',
        tableHeaders: ['Rule ID', 'Default', 'Description'],
        enabledLabel: 'On',
        disabledLabel: 'Off',
    },
    {
        code: 'zh',
        rulesDir: path.join(ROOT_DIR, 'docs', 'zh', 'rules'),
        indexPath: path.join(ROOT_DIR, 'docs', 'zh', 'rules', 'README.md'),
        summaryHeading: '## 规则说明',
        tableHeaders: ['规则 ID', '默认行为', '说明'],
        enabledLabel: '开启',
        disabledLabel: '关闭',
    },
];

const loadOxfmtOptions = async () => {
    const raw = JSON.parse(await fs.readFile(OXFMTRC_PATH, 'utf8'));
    const {
        $schema: _schema,
        associations: _associations,
        ignorePatterns: _ignored,
        overrides: _overrides,
        ...options
    } = raw;
    return options;
};

const loadSourceRules = async () => {
    const server = await createServer({
        root: ROOT_DIR,
        server: { middlewareMode: true },
        appType: 'custom',
        optimizeDeps: { noDiscovery: true },
        logLevel: 'silent',
    });

    try {
        const [{ rules }, { DEFAULT_CATEGORIES }] = await Promise.all([
            server.ssrLoadModule('/src/rules/index.ts'),
            server.ssrLoadModule('/src/core/config.ts'),
        ]);
        return { rules, defaultCategories: DEFAULT_CATEGORIES };
    } finally {
        await server.close();
    }
};

/** 判断规则是否在零配置下默认启用（单一实现，frontmatter 与总览表共用同一口径）。 */
const isZeroConfigEnabled = (meta, defaultCategories) =>
    defaultCategories[meta.category] === 'on' && meta.safety === 'safe' && meta.defaultEnabled;

const buildFrontmatter = (meta, defaultCategories) => {
    const zeroConfigEnabled = isZeroConfigEnabled(meta, defaultCategories);
    const supportsTidyAst = meta.phase !== 'lint-fix';

    return [
        '---',
        `ruleId: ${meta.id}`,
        `category: ${meta.category}`,
        `safety: ${meta.safety}`,
        `zeroConfigEnabled: ${zeroConfigEnabled}`,
        `defaultEnabled: ${meta.defaultEnabled}`,
        `supportsTidyAst: ${supportsTidyAst}`,
        '---',
    ].join('\n');
};

const replaceFrontmatter = (content, frontmatter) => {
    const normalized = content.replaceAll('\r\n', '\n');
    // 仅当文档以 frontmatter 开头时才剥离，避免把正文首个 `---...---` 块误当 frontmatter。
    const body = normalized.startsWith('---\n')
        ? normalized.replace(/^---\n[\s\S]*?\n---\n*/u, '')
        : normalized;
    return `${frontmatter}\n\n${body}`;
};

const escapeRegex = (text) => text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

const extractSummary = (content, summaryHeading, relPath) => {
    const normalized = content.replaceAll('\r\n', '\n');
    const pattern = new RegExp(`^${escapeRegex(summaryHeading)}\\n+([^\\n]+)`, 'mu');
    const match = pattern.exec(normalized);
    if (!match) {
        throw new Error(`Missing "${summaryHeading}" summary paragraph in ${relPath}.`);
    }
    return match[1].trim().replaceAll('|', String.raw`\|`);
};

const sortRules = (rules) =>
    [...rules].sort((a, b) => {
        const byCat = CATEGORY_ORDER[a.meta.category] - CATEGORY_ORDER[b.meta.category];
        if (byCat !== 0) {
            return byCat;
        }
        return a.meta.id < b.meta.id ? -1 : a.meta.id > b.meta.id ? 1 : 0;
    });

const buildRulesTable = (entries, localeConfig) => {
    const header = localeConfig.tableHeaders;
    const rows = entries.map(({ meta, zeroConfigEnabled, summary }) => {
        const [category, name] = meta.id.split('/');
        return [
            `[\`${meta.id}\`](${category}/${name}.md)`,
            zeroConfigEnabled ? localeConfig.enabledLabel : localeConfig.disabledLabel,
            summary,
        ];
    });

    const formatRow = (cols) => `| ${cols.join(' | ')} |`;
    const separator = header.map(() => '---');
    return [formatRow(header), formatRow(separator), ...rows.map(formatRow)].join('\n');
};

const replaceRulesTable = (content, table, indexRelPath) => {
    const normalized = content.replaceAll('\r\n', '\n');
    const startIdx = normalized.indexOf(TABLE_START_MARKER);
    const endIdx = normalized.indexOf(TABLE_END_MARKER);
    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
        throw new Error(
            `Missing valid ${TABLE_START_MARKER} / ${TABLE_END_MARKER} markers in ${indexRelPath}`,
        );
    }
    const before = normalized.slice(0, startIdx + TABLE_START_MARKER.length);
    const after = normalized.slice(endIdx);
    return `${before}\n\n${table}\n\n${after}`;
};

const formatMarkdown = async (filePath, content, oxfmtOptions) => {
    const result = await format(filePath, content, oxfmtOptions);
    if (result.errors.length > 0) {
        throw new Error(
            `Failed to format ${path.relative(ROOT_DIR, filePath)}: ${result.errors[0].message}`,
        );
    }
    return result.code;
};

const syncFile = async (filePath, nextContent, oxfmtOptions, isCheck, staleFiles) => {
    const formatted = await formatMarkdown(filePath, nextContent, oxfmtOptions);
    const prevContent = (await fs.readFile(filePath, 'utf8')).replaceAll('\r\n', '\n');
    if (prevContent === formatted) {
        return;
    }
    const relPath = path.relative(ROOT_DIR, filePath);
    if (isCheck) {
        staleFiles.push(relPath);
        return;
    }
    await fs.writeFile(filePath, formatted, 'utf8');
    console.log(`Updated ${relPath}`);
};

/** 递归收集指定语言规则目录下除 README 外的全部规则文档相对路径（`<category>/<name>.md`）。 */
const collectRuleDocPaths = async (rulesDir) => {
    const docPaths = [];
    for (const dirEntry of await fs.readdir(rulesDir, { withFileTypes: true })) {
        if (!dirEntry.isDirectory()) {
            continue;
        }
        const categoryDir = path.join(rulesDir, dirEntry.name);
        for (const fileEntry of await fs.readdir(categoryDir, { withFileTypes: true })) {
            if (fileEntry.isFile() && fileEntry.name.endsWith('.md')) {
                docPaths.push(`${dirEntry.name}/${fileEntry.name}`);
            }
        }
    }
    return docPaths;
};

const syncLocaleDocs = async (
    localeConfig,
    sortedRules,
    defaultCategories,
    oxfmtOptions,
    isCheck,
    staleFiles,
) => {
    const tableEntries = [];

    for (const { meta } of sortedRules) {
        const docPath = path.join(localeConfig.rulesDir, `${meta.id}.md`);
        const relPath = path.relative(ROOT_DIR, docPath);
        let raw;
        try {
            raw = await fs.readFile(docPath, 'utf8');
        } catch (error) {
            throw new Error(
                `Missing ${localeConfig.code} rule doc for "${meta.id}": expected ${relPath}.`,
                { cause: error },
            );
        }
        const frontmatter = buildFrontmatter(meta, defaultCategories);
        const nextContent = replaceFrontmatter(raw, frontmatter);
        await syncFile(docPath, nextContent, oxfmtOptions, isCheck, staleFiles);

        tableEntries.push({
            meta,
            zeroConfigEnabled: isZeroConfigEnabled(meta, defaultCategories),
            summary: extractSummary(nextContent, localeConfig.summaryHeading, relPath),
        });
    }

    // 孤儿文档检测：注册表中不存在的规则留下的文档不应被长期遗漏。
    const expectedDocPaths = new Set(sortedRules.map(({ meta }) => `${meta.id}.md`));
    const orphanDocs = (await collectRuleDocPaths(localeConfig.rulesDir)).filter(
        (docPath) => !expectedDocPaths.has(docPath),
    );
    if (orphanDocs.length > 0) {
        const rulesRelDir = path.relative(ROOT_DIR, localeConfig.rulesDir).replaceAll('\\', '/');
        const message = `Orphan ${localeConfig.code} rule docs without a registered rule: ${orphanDocs.join(', ')}`;
        if (isCheck) {
            console.error(message);
            staleFiles.push(...orphanDocs.map((docPath) => `${rulesRelDir}/${docPath}`));
        } else {
            console.warn(`[warn] ${message}`);
        }
    }

    const indexRelPath = path.relative(ROOT_DIR, localeConfig.indexPath);
    const indexRaw = await fs.readFile(localeConfig.indexPath, 'utf8');
    const table = buildRulesTable(tableEntries, localeConfig);
    const nextIndex = replaceRulesTable(indexRaw, table, indexRelPath);
    await syncFile(localeConfig.indexPath, nextIndex, oxfmtOptions, isCheck, staleFiles);
};

const main = async () => {
    const isCheck = process.argv.includes('--check');
    const [{ rules, defaultCategories }, oxfmtOptions] = await Promise.all([
        loadSourceRules(),
        loadOxfmtOptions(),
    ]);
    const sortedRules = sortRules(rules);
    const staleFiles = [];

    for (const localeConfig of DOC_LOCALES) {
        await syncLocaleDocs(
            localeConfig,
            sortedRules,
            defaultCategories,
            oxfmtOptions,
            isCheck,
            staleFiles,
        );
    }

    if (isCheck && staleFiles.length > 0) {
        console.error(
            `Rule docs are out of sync (${staleFiles.join(', ')}). Run "pnpm docs:gen" to update.`,
        );
        process.exitCode = 1;
    }
};

await main();
