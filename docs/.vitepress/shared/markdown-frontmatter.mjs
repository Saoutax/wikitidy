/**
 * 分离 Markdown 开头的元数据和正文，保留正文中的分隔线。
 * @param {string} markdown Markdown 源码
 * @returns {{ frontmatter: string, body: string }} 归一化换行后的元数据和正文
 */
export const splitFrontmatter = markdown => {
    const normalized = markdown.replaceAll('\r\n', '\n');
    const block = /^---\n((?:[^\n]*\n)*?)---(?:\n|$)\n*/u.exec(normalized);
    return block === null
        ? { frontmatter: '', body: normalized }
        : { frontmatter: block[1], body: normalized.slice(block[0].length) };
};
