import type { MarkdownRenderer } from 'vitepress';

interface MarkdownEnvLike {
    readonly relativePath?: string;
}

const RULE_DOC_PATH_RE = /^rules\/((?:style|lint|hygiene)\/[^/]+)\.md$/u;
const HTML_LINK_OPEN_RE = /^<a\b[^>]*>$/iu;
const HTML_LINK_CLOSE_RE = /^<\/a\s*>$/iu;

const extractCurrentRuleId = (env: unknown): string | undefined => {
    if (typeof env !== 'object' || env === null) {
        return undefined;
    }
    const { relativePath } = env as MarkdownEnvLike;
    if (typeof relativePath !== 'string') {
        return undefined;
    }
    const normalized = relativePath.replaceAll('\\', '/');
    return RULE_DOC_PATH_RE.exec(normalized)?.[1];
};

/**
 * markdown-it 插件：将正文中精确匹配已注册规则 ID 的行内代码自动包裹为对应规则页链接。
 *
 * 自动跳过标题内、已在链接内及指向当前规则页自身的片段，不改动 Markdown 源文件。
 */
export const createRuleIdAutolinkPlugin =
    (knownRuleIds: ReadonlySet<string>): ((md: MarkdownRenderer) => void) =>
    (md) => {
        md.core.ruler.push('wikitidy-rule-id-autolink', (state) => {
            const currentRuleId = extractCurrentRuleId(state.env);
            let headingDepth = 0;

            for (const token of state.tokens) {
                if (token.type === 'heading_open') {
                    headingDepth += 1;
                    continue;
                }
                if (token.type === 'heading_close') {
                    headingDepth = Math.max(0, headingDepth - 1);
                    continue;
                }
                if (headingDepth > 0 || token.type !== 'inline' || !token.children) {
                    continue;
                }

                let linkDepth = 0;
                let htmlAnchorDepth = 0;
                let mutated = false;
                const nextChildren: typeof token.children = [];

                for (const child of token.children) {
                    if (child.type === 'link_open') {
                        linkDepth += 1;
                        nextChildren.push(child);
                        continue;
                    }
                    if (child.type === 'link_close') {
                        linkDepth = Math.max(0, linkDepth - 1);
                        nextChildren.push(child);
                        continue;
                    }
                    if (child.type === 'html_inline') {
                        const trimmed = child.content.trim();
                        if (HTML_LINK_OPEN_RE.test(trimmed)) {
                            htmlAnchorDepth += 1;
                        } else if (HTML_LINK_CLOSE_RE.test(trimmed)) {
                            htmlAnchorDepth = Math.max(0, htmlAnchorDepth - 1);
                        }
                        nextChildren.push(child);
                        continue;
                    }

                    if (
                        child.type === 'code_inline' &&
                        linkDepth === 0 &&
                        htmlAnchorDepth === 0 &&
                        knownRuleIds.has(child.content) &&
                        child.content !== currentRuleId
                    ) {
                        const linkOpen = new state.Token('link_open', 'a', 1);
                        linkOpen.attrSet('href', `/rules/${child.content}`);
                        linkOpen.attrSet('class', 'wt-rule-autolink');

                        const linkClose = new state.Token('link_close', 'a', -1);
                        nextChildren.push(linkOpen, child, linkClose);
                        mutated = true;
                        continue;
                    }

                    nextChildren.push(child);
                }

                if (mutated) {
                    token.children = nextChildren;
                }
            }
        });
    };
