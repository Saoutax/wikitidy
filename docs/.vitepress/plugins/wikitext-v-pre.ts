import type { MarkdownRenderer } from 'vitepress';

/**
 * markdown-it 插件：为包含 MediaWiki 模板/参数花括号（`{{` 或 `}}`）的行内代码自动添加 `v-pre`，
 * 防止 Vue 模板编译器将 wikitext 模板语法误解析为插值表达式。
 */
export const wikitextVPrePlugin = (md: MarkdownRenderer): void => {
    const defaultCodeInline = md.renderer.rules.code_inline;

    md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        if (token.content.includes('{{') || token.content.includes('}}')) {
            token.attrSet('v-pre', '');
        }
        if (defaultCodeInline) {
            return defaultCodeInline(tokens, idx, options, env, self);
        }
        return self.renderToken(tokens, idx, options);
    };
};
