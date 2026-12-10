import fs from 'node:fs/promises';
import path from 'node:path';
import { createMarkdownRenderer, defineLoader, type MarkdownRenderer } from 'vitepress';
import { DOCS_ROOT } from '../shared/rule-docs.js';
import {
    parseRuleFrontmatter,
    parseSimpleFrontmatter,
    type RuleDocMeta,
} from '../shared/rule-meta.js';

/** 单条站内链接悬停预览数据（页面级或小节级）。 */
export interface LinkPreviewItem {
    /** 渲染后的标题 HTML（保留行内代码等格式，不含嵌套链接）。 */
    readonly titleHtml: string;
    /** 仅小节预览时存在：所属页面纯文本标题。 */
    readonly pageTitle?: string;
    /** 渲染后的首段摘要 HTML（保留行内代码、加粗等格式，不含嵌套链接）。 */
    readonly summaryHtml: string;
    /** 仅规则页主预览时存在：规则结构化元数据。 */
    readonly ruleMeta?: RuleDocMeta;
}

/** 键为规范化站内路径（含可选 `#锚点`）的悬停预览索引表。 */
export type LinkPreviewMap = Readonly<Record<string, LinkPreviewItem>>;

declare const data: LinkPreviewMap;
export { data };

type MarkdownToken = ReturnType<MarkdownRenderer['parse']>[number];

const HTML_ANCHOR_OPEN_RE = /^<a\b[^>]*>$/iu;
const HTML_ANCHOR_CLOSE_RE = /^<\/a\s*>$/iu;

const REWRITES: Readonly<Record<string, string>> = {
    'rules/README.md': 'rules/index.md',
    'zh/rules/README.md': 'zh/rules/index.md',
};

const RULE_SUMMARY_HEADINGS = new Set(['Rule Details', '规则说明']);

const collectMarkdownFiles = async (dir: string, baseDir: string): Promise<string[]> => {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
        if (entry.name.startsWith('.')) {
            continue;
        }
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...(await collectMarkdownFiles(fullPath, baseDir)));
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
            files.push(path.relative(baseDir, fullPath).replaceAll('\\', '/'));
        }
    }

    return files;
};

const toCleanRoute = (relativePath: string): string => {
    const rewritten = REWRITES[relativePath] ?? relativePath;
    if (rewritten === 'index.md') {
        return '/';
    }
    if (rewritten.endsWith('/index.md')) {
        return `/${rewritten.slice(0, -'index.md'.length)}`;
    }
    return `/${rewritten.slice(0, -'.md'.length)}`;
};

const stripFrontmatter = (raw: string): string => {
    const normalized = raw.replaceAll('\r\n', '\n');
    if (!normalized.startsWith('---\n')) {
        return normalized;
    }
    return normalized.replace(/^---\n[\s\S]*?\n---\n*/u, '');
};

/** 过滤标题锚点链接与所有嵌套链接标签，仅保留安全的行内格式内容。 */
const sanitizeInlineChildren = (children: readonly MarkdownToken[]): MarkdownToken[] => {
    const safe: MarkdownToken[] = [];
    let skippingHeaderAnchor = false;

    for (const child of children) {
        if (child.type === 'link_open') {
            const className = child.attrGet('class') ?? '';
            if (className.split(/\s+/u).includes('header-anchor')) {
                skippingHeaderAnchor = true;
            }
            continue;
        }
        if (child.type === 'link_close') {
            if (skippingHeaderAnchor) {
                skippingHeaderAnchor = false;
            }
            continue;
        }
        if (skippingHeaderAnchor) {
            continue;
        }
        if (child.type === 'html_inline') {
            const trimmed = child.content.trim();
            if (HTML_ANCHOR_OPEN_RE.test(trimmed) || HTML_ANCHOR_CLOSE_RE.test(trimmed)) {
                continue;
            }
        }
        safe.push(child);
    }

    return safe;
};

const renderSafeInlineHtml = (
    token: MarkdownToken | undefined,
    md: MarkdownRenderer,
    env: Record<string, unknown>,
): string => {
    if (token?.type !== 'inline' || !token.children) {
        return '';
    }
    const safeChildren = sanitizeInlineChildren(token.children);
    return md.renderer.renderInline(safeChildren, md.options, env).trim();
};

const extractPlainText = (token: MarkdownToken | undefined): string => {
    if (token?.type !== 'inline' || !token.children) {
        return '';
    }
    const safeChildren = sanitizeInlineChildren(token.children);
    return safeChildren
        .map((child) => {
            if (child.type === 'text' || child.type === 'code_inline') {
                return child.content;
            }
            if (child.type === 'softbreak' || child.type === 'hardbreak') {
                return ' ';
            }
            return '';
        })
        .join('')
        .trim();
};

const headingLevel = (tag: string): number => Number.parseInt(tag.slice(1), 10);

/** 在令牌区间 `[startIdx, endIdx)` 中提取首个摘要段落 HTML（优先顶层段落，其次列表首项）。 */
const extractFirstSummaryHtml = (
    tokens: readonly MarkdownToken[],
    startIdx: number,
    endIdx: number,
    md: MarkdownRenderer,
    env: Record<string, unknown>,
): string => {
    let containerDepth = 0;
    let fallbackHtml = '';

    for (let i = startIdx; i < endIdx; i += 1) {
        const token = tokens[i];
        if (
            token.type === 'blockquote_open' ||
            token.type === 'bullet_list_open' ||
            token.type === 'ordered_list_open' ||
            token.type.startsWith('container_')
        ) {
            if (token.nesting === 1) {
                containerDepth += 1;
            } else if (token.nesting === -1) {
                containerDepth = Math.max(0, containerDepth - 1);
            }
            continue;
        }
        if (
            token.type === 'blockquote_close' ||
            token.type === 'bullet_list_close' ||
            token.type === 'ordered_list_close'
        ) {
            containerDepth = Math.max(0, containerDepth - 1);
            continue;
        }
        if (token.type === 'paragraph_open') {
            const html = renderSafeInlineHtml(tokens[i + 1], md, env);
            if (!html) {
                continue;
            }
            if (containerDepth === 0) {
                return html;
            }
            if (!fallbackHtml) {
                fallbackHtml = html;
            }
        }
    }

    return fallbackHtml;
};

const extractHomeHeroMeta = (raw: string): { name: string; tagline: string } | undefined => {
    const normalized = raw.replaceAll('\r\n', '\n');
    if (!normalized.startsWith('---\n')) {
        return undefined;
    }
    const endIdx = normalized.indexOf('\n---', 4);
    if (endIdx === -1) {
        return undefined;
    }
    const block = normalized.slice(4, endIdx);
    const nameMatch = /^\s*name:\s*(.+)$/mu.exec(block);
    const taglineMatch = /^\s*tagline:\s*(.+)$/mu.exec(block);
    const textMatch = /^\s*text:\s*(.+)$/mu.exec(block);
    const clean = (value: string | undefined): string =>
        value ? value.trim().replaceAll(/^['"]|['"]$/gu, '') : '';

    const name = clean(nameMatch?.[1]);
    const tagline = clean(taglineMatch?.[1]) || clean(textMatch?.[1]);
    if (!name && !tagline) {
        return undefined;
    }
    return { name, tagline };
};

export default defineLoader({
    watch: ['../../**/*.md'],
    async load(): Promise<LinkPreviewMap> {
        const md = await createMarkdownRenderer(DOCS_ROOT, { html: true });
        const files = await collectMarkdownFiles(DOCS_ROOT, DOCS_ROOT);
        const previews: Record<string, LinkPreviewItem> = {};

        for (const relativePath of files) {
            const fullPath = path.join(DOCS_ROOT, relativePath);
            const raw = await fs.readFile(fullPath, 'utf8');
            const route = toCleanRoute(relativePath);
            const frontmatter = parseSimpleFrontmatter(raw);
            const ruleMeta = parseRuleFrontmatter(frontmatter);

            if (frontmatter.layout === 'home') {
                const hero = extractHomeHeroMeta(raw);
                if (hero) {
                    previews[route] = {
                        titleHtml: hero.name || 'wikitidy',
                        summaryHtml: hero.tagline,
                    };
                }
                continue;
            }

            const body = stripFrontmatter(raw);
            const env: Record<string, unknown> = { relativePath };
            const tokens = md.parse(body, env);

            // 定位全部标题位置与层级
            interface HeadingInfo {
                readonly index: number;
                readonly level: number;
                readonly id: string;
                readonly titleHtml: string;
                readonly plainText: string;
            }
            const headings: HeadingInfo[] = [];
            for (let i = 0; i < tokens.length; i += 1) {
                const token = tokens[i];
                if (token.type === 'heading_open') {
                    const inlineToken = tokens[i + 1];
                    headings.push({
                        index: i,
                        level: headingLevel(token.tag),
                        id: token.attrGet('id') ?? '',
                        titleHtml: renderSafeInlineHtml(inlineToken, md, env),
                        plainText: extractPlainText(inlineToken),
                    });
                }
            }

            const h1 = headings.find((heading) => heading.level === 1);
            const pageTitleHtml = h1?.titleHtml ?? frontmatter.title ?? route;
            const pagePlainTitle = h1?.plainText ?? frontmatter.title ?? route;

            // 页面主摘要：规则页优先取「Rule Details / 规则说明」小节首段；其他页面取正文首段
            let pageSummaryHtml = '';
            if (ruleMeta) {
                const descHeadingIdx = headings.findIndex(
                    (heading) =>
                        heading.level === 2 && RULE_SUMMARY_HEADINGS.has(heading.plainText),
                );
                if (descHeadingIdx !== -1) {
                    const start = headings[descHeadingIdx].index + 3;
                    const nextHeading = headings
                        .slice(descHeadingIdx + 1)
                        .find((heading) => heading.level <= 2);
                    const end = nextHeading ? nextHeading.index : tokens.length;
                    pageSummaryHtml = extractFirstSummaryHtml(tokens, start, end, md, env);
                }
            }
            if (!pageSummaryHtml) {
                const start = h1 ? h1.index + 3 : 0;
                pageSummaryHtml = extractFirstSummaryHtml(tokens, start, tokens.length, md, env);
            }

            previews[route] = {
                titleHtml: pageTitleHtml,
                summaryHtml: pageSummaryHtml,
                ...(ruleMeta ? { ruleMeta } : {}),
            };

            // 为每个带锚点的二级及以上小节建立悬停预览条目
            for (let idx = 0; idx < headings.length; idx += 1) {
                const heading = headings[idx];
                if (heading.level < 2 || !heading.id) {
                    continue;
                }
                const nextBoundary = headings
                    .slice(idx + 1)
                    .find((candidate) => candidate.level <= heading.level);
                const sectionEnd = nextBoundary ? nextBoundary.index : tokens.length;
                const sectionSummary = extractFirstSummaryHtml(
                    tokens,
                    heading.index + 3,
                    sectionEnd,
                    md,
                    env,
                );

                previews[`${route}#${heading.id}`] = {
                    titleHtml: heading.titleHtml,
                    pageTitle: pagePlainTitle,
                    summaryHtml: sectionSummary,
                };
            }
        }

        return previews;
    },
});
