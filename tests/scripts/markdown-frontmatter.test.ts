import { describe, expect, it } from 'vitest';
import { splitFrontmatter } from '../../docs/.vitepress/shared/markdown-frontmatter.mjs';

describe('文档元数据分隔', () => {
    it('空元数据仅消耗自身分隔线，保留正文中的分隔线', () => {
        const body = '# 规则\n\n---\n\n正文\n';
        expect(splitFrontmatter(`---\n---\n\n${body}`)).toEqual({ frontmatter: '', body });
        expect(splitFrontmatter(body)).toEqual({ frontmatter: '', body });
    });

    it('读取 CRLF 文档中的元数据，忽略元数据中非独立的分隔符', () => {
        expect(splitFrontmatter('---\r\nold: true\r\n---example\r\n---\r\n\r\n正文')).toEqual({
            frontmatter: 'old: true\n---example\n',
            body: '正文',
        });
        expect(splitFrontmatter('---\nold: true\n---example')).toEqual({
            frontmatter: '',
            body: '---\nold: true\n---example',
        });
    });
});
