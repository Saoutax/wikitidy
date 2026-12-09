import type { MarkdownRenderer } from 'vitepress';

interface MarkdownEnvLike {
    readonly relativePath?: string;
}

const RULE_DOC_PATH_RE = /^rules\/(?:style|lint|hygiene)\/[^/]+\.md$/u;

const isRuleDocPage = (env: unknown): boolean => {
    if (typeof env !== 'object' || env === null) {
        return false;
    }
    const { relativePath } = env as MarkdownEnvLike;
    if (typeof relativePath !== 'string') {
        return false;
    }
    return RULE_DOC_PATH_RE.test(relativePath.replaceAll('\\', '/'));
};

/**
 * markdown-it 插件：在规则文档的首个 H1 标题后自动注入 `<RuleMeta />` 组件，
 * 以便在不修改 Markdown 源文件的前提下展示规则属性卡片。
 */
export const ruleMetaInjectPlugin = (md: MarkdownRenderer): void => {
    md.core.ruler.push('wikitidy-rule-meta-inject', (state) => {
        if (!isRuleDocPage(state.env)) {
            return;
        }

        const firstH1CloseIdx = state.tokens.findIndex(
            (token) => token.type === 'heading_close' && token.tag === 'h1',
        );
        if (firstH1CloseIdx === -1) {
            return;
        }

        const metaToken = new state.Token('html_block', '', 0);
        metaToken.content = '<RuleMeta />\n';
        state.tokens.splice(firstH1CloseIdx + 1, 0, metaToken);
    });
};
