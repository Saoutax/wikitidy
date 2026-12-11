import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitepress';
import { browserParserPlugin } from './playground/browser-parser-plugin.js';
import { localeContainerTitlePlugin } from './plugins/locale-container-title.js';
import { createRuleIdAutolinkPlugin } from './plugins/rule-id-autolink.js';
import { ruleMetaInjectPlugin } from './plugins/rule-meta-inject.js';
import { wikitextVPrePlugin } from './plugins/wikitext-v-pre.js';
import { loadRuleDocs, REPO_ROOT } from './shared/rule-docs.js';
import { buildSidebar } from './sidebar.js';

interface PackageJsonMeta {
    readonly version: string;
}

const pkg = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'),
) as PackageJsonMeta;

const enRuleDocs = loadRuleDocs('en');
const zhRuleDocs = loadRuleDocs('zh');
const knownRuleIds = new Set([...enRuleDocs, ...zhRuleDocs].map((entry) => entry.meta.id));

const REPO_URL = 'https://github.com/Saoutax/wikitidy';
const NPM_URL = 'https://www.npmjs.com/package/wikitidy';

export default defineConfig({
    title: 'wikitidy',
    base: '/wikitidy/',
    cleanUrls: true,
    lastUpdated: true,

    vite: {
        plugins: [browserParserPlugin()],
        optimizeDeps: { exclude: ['wikiparser-node'] },
        worker: { format: 'es', plugins: () => [browserParserPlugin()] },
    },

    rewrites: {
        'rules/README.md': 'rules/index.md',
        'zh/rules/README.md': 'zh/rules/index.md',
    },

    markdown: {
        config: (md) => {
            md.use(wikitextVPrePlugin);
            md.use(createRuleIdAutolinkPlugin(knownRuleIds));
            md.use(ruleMetaInjectPlugin);
            md.use(localeContainerTitlePlugin);
        },
    },

    locales: {
        root: {
            label: 'English',
            lang: 'en-US',
            description:
                'Format, safely fix, and clean up MediaWiki wikitext. Site-independent, idempotent, and zero-config safe by default.',
            themeConfig: {
                nav: [
                    {
                        text: 'Guide',
                        link: '/getting-started',
                        activeMatch: '^/(getting-started|configuration|api)',
                    },
                    {
                        text: 'Playground',
                        link: '/playground',
                    },
                    {
                        text: 'Rules',
                        link: '/rules/',
                        activeMatch: '^/rules/',
                    },
                    {
                        text: `v${pkg.version}`,
                        link: `${REPO_URL}/blob/main/CHANGELOG.md`,
                    },
                ],

                sidebar: buildSidebar('en', enRuleDocs),

                outline: {
                    level: [2, 3],
                    label: 'On this page',
                },

                editLink: {
                    pattern: `${REPO_URL}/edit/main/docs/:path`,
                    text: 'Edit this page on GitHub',
                },

                docFooter: {
                    prev: 'Previous page',
                    next: 'Next page',
                },

                lastUpdated: {
                    text: 'Last updated',
                    formatOptions: {
                        dateStyle: 'short',
                        timeStyle: 'short',
                    },
                },

                socialLinks: [
                    { icon: 'github', link: REPO_URL, ariaLabel: 'GitHub Repository' },
                    { icon: 'npm', link: NPM_URL, ariaLabel: 'npm Package' },
                ],

                notFound: {
                    title: 'PAGE NOT FOUND',
                    quote: 'The documentation page you requested does not exist, may have moved, or has not been created yet.',
                    linkLabel: 'Back to Home',
                    linkText: 'Take me home',
                },

                footer: {
                    message: 'Released under the GPL-3.0-or-later License.',
                    copyright: 'Copyright © Saoutax',
                },
            },
        },

        zh: {
            label: '简体中文',
            lang: 'zh-CN',
            link: '/zh/',
            description:
                '格式化、安全修复并清理 MediaWiki wikitext。站点无关、幂等可靠、零配置安全默认。',
            themeConfig: {
                nav: [
                    {
                        text: '指南',
                        link: '/zh/getting-started',
                        activeMatch: '^/zh/(getting-started|configuration|api)',
                    },
                    {
                        text: '在线试用',
                        link: '/zh/playground',
                    },
                    {
                        text: '规则参考',
                        link: '/zh/rules/',
                        activeMatch: '^/zh/rules/',
                    },
                    {
                        text: `v${pkg.version}`,
                        link: `${REPO_URL}/blob/main/CHANGELOG.md`,
                    },
                ],

                sidebar: buildSidebar('zh', zhRuleDocs),

                outline: {
                    level: [2, 3],
                    label: '页面导航',
                },

                editLink: {
                    pattern: `${REPO_URL}/edit/main/docs/:path`,
                    text: '在 GitHub 上编辑此页',
                },

                docFooter: {
                    prev: '上一页',
                    next: '下一页',
                },

                lastUpdated: {
                    text: '最后更新于',
                    formatOptions: {
                        dateStyle: 'short',
                        timeStyle: 'short',
                    },
                },

                socialLinks: [
                    { icon: 'github', link: REPO_URL, ariaLabel: 'GitHub 仓库' },
                    { icon: 'npm', link: NPM_URL, ariaLabel: 'npm 包页面' },
                ],

                darkModeSwitchLabel: '外观',
                lightModeSwitchTitle: '切换到浅色模式',
                darkModeSwitchTitle: '切换到深色模式',
                sidebarMenuLabel: '菜单',
                returnToTopLabel: '返回顶部',
                langMenuLabel: '多语言',
                skipToContentLabel: '跳转到正文',

                notFound: {
                    title: '页面未找到',
                    quote: '你访问的文档路径不存在，可能已移动或尚未创建。',
                    linkLabel: '返回首页',
                    linkText: '返回首页',
                },

                footer: {
                    message: '基于 GPL-3.0-or-later 许可发布',
                    copyright: 'Copyright © Saoutax',
                },
            },
        },
    },

    themeConfig: {
        search: {
            provider: 'local',
            options: {
                locales: {
                    zh: {
                        translations: {
                            button: {
                                buttonText: '搜索文档',
                                buttonAriaLabel: '搜索文档',
                            },
                            modal: {
                                displayDetails: '显示详情列表',
                                resetButtonTitle: '清除查询条件',
                                backButtonTitle: '关闭搜索',
                                noResultsText: '无法找到相关结果',
                                footer: {
                                    selectText: '选择',
                                    selectKeyAriaLabel: '回车',
                                    navigateText: '切换',
                                    navigateUpKeyAriaLabel: '上箭头',
                                    navigateDownKeyAriaLabel: '下箭头',
                                    closeText: '关闭',
                                    closeKeyAriaLabel: '退出键',
                                },
                            },
                        },
                    },
                },
                miniSearch: {
                    options: {
                        // 该函数会由 VitePress 序列化到客户端，不得引用外部作用域变量。
                        tokenize: (text: string): string[] => {
                            const tokens: string[] = [];
                            const latin = text.toLowerCase().match(/[a-z0-9_/-]+/gu);
                            if (latin) {
                                for (const word of latin) {
                                    tokens.push(word);
                                    for (const part of word.split(/[/-]+/u)) {
                                        if (part && part !== word) {
                                            tokens.push(part);
                                        }
                                    }
                                }
                            }
                            if (
                                typeof Intl !== 'undefined' &&
                                typeof Intl.Segmenter === 'function'
                            ) {
                                const segmenter = new Intl.Segmenter('zh-CN', {
                                    granularity: 'word',
                                });
                                for (const { segment, isWordLike } of segmenter.segment(text)) {
                                    if (isWordLike && /\p{Script=Han}/u.test(segment)) {
                                        tokens.push(segment);
                                        if (segment.length > 1) {
                                            for (const ch of segment) {
                                                tokens.push(ch);
                                            }
                                        }
                                    }
                                }
                            } else {
                                const han = text.match(/\p{Script=Han}/gu);
                                if (han) {
                                    tokens.push(...han);
                                }
                            }
                            return tokens;
                        },
                    },
                    searchOptions: {
                        fuzzy: 0.2,
                        prefix: true,
                        boost: { title: 4, text: 2, titles: 1 },
                    },
                },
            },
        },
    },
});
