import type { MarkdownRenderer } from 'vitepress';
import { extractLocaleFromEnv } from '../shared/rule-meta.js';

const DEFAULT_EN_TITLES: Readonly<Record<string, string>> = {
    note: 'NOTE',
    tip: 'TIP',
    info: 'INFO',
    important: 'IMPORTANT',
    warning: 'WARNING',
    caution: 'CAUTION',
    danger: 'DANGER',
};

const ZH_ALERT_TITLES: Readonly<Record<string, string>> = {
    note: '说明',
    tip: '提示',
    info: '信息',
    important: '重要',
    warning: '注意',
    caution: '警告',
    danger: '警告',
};

interface AlertMeta {
    readonly title?: unknown;
    readonly type?: unknown;
}

/**
 * markdown-it 插件：在中文页面中将未自定义标题的 GitHub Alert 默认英文标题本地化为中文，
 * 避免全站共享 `markdown.container` 配置覆盖英文页默认标题。
 */
export const localeContainerTitlePlugin = (md: MarkdownRenderer): void => {
    md.core.ruler.push('wikitidy-locale-container-title', (state) => {
        if (extractLocaleFromEnv(state.env) !== 'zh') {
            return;
        }

        for (const token of state.tokens) {
            if (token.type !== 'github_alert_open' || !token.meta) {
                continue;
            }
            const meta = token.meta as AlertMeta;
            if (typeof meta.type !== 'string' || typeof meta.title !== 'string') {
                continue;
            }
            const zhTitle = ZH_ALERT_TITLES[meta.type];
            const defaultEnTitle = DEFAULT_EN_TITLES[meta.type];
            if (zhTitle && defaultEnTitle && meta.title === defaultEnTitle) {
                token.meta = {
                    ...meta,
                    title: zhTitle,
                };
            }
        }
    });
};
