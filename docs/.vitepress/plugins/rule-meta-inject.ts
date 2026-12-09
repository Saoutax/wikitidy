import type { MarkdownRenderer } from 'vitepress';
import { extractRuleIdFromEnv } from '../shared/rule-meta.js';

/**
 * markdown-it 插件：在规则文档的首个 H1 标题后自动注入 `<RuleMeta />` 组件，
 * 以便在不修改 Markdown 源文件的前提下展示规则属性卡片。
 */
export const ruleMetaInjectPlugin = (md: MarkdownRenderer): void => {
    md.core.ruler.push('wikitidy-rule-meta-inject', (state) => {
        if (extractRuleIdFromEnv(state.env) === undefined) {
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
