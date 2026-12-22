import { describe, expect, it } from 'vitest';
import Parser from 'wikiparser-node';
import { createElementIndexLocator } from '../../src/utils/ast.js';

describe('createElementIndexLocator', () => {
    it('matches root.elementFromIndex() across every offset of complex wikitext', () => {
        const source = [
            '== Heading ==',
            'Text [[Link|Label]] and [https://example.org ext].',
            '{{Template|a=1|b={{Inner|x}}}}',
            '{| class="wikitable" id="a" id="a"',
            '| cell 1 || cell 2',
            '|}',
            '<span class="x" class="x">hi</span>',
            '<charinsert>a\n b</charinsert>',
            '<!-- comment -->',
            '[[Category:Test#frag]]',
        ].join('\n');

        const root = Parser.parse(source);
        const locate = createElementIndexLocator(root);

        for (let i = -source.length - 1; i <= source.length + 1; i++) {
            expect(locate(i), `index ${i}`).toBe(root.elementFromIndex(i));
        }
    });
});
