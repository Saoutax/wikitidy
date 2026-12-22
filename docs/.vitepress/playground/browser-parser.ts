import type Parser from 'wikiparser-node';
import type { Config } from 'wikiparser-node';
import type {
    CategoryToken,
    ConverterToken,
    ParameterToken,
    QuoteToken,
    TranscludeToken,
} from 'wikiparser-node/dist/internal.js';
import type { AstChild } from '../../../src/utils/ast.js';
import { prepareBrowserHtmlTags } from './browser-html-tags.js';
import { findPrototype, getBrowserGetter } from './browser-prototype.js';

interface BrowserNode {
    readonly parentNode?: BrowserElement;
    removeInternal(): void;
    setAttribute(key: 'parentNode', value: undefined): void;
}

interface BrowserElement extends BrowserNode {
    readonly childNodes: ReadonlyArray<AstChild & BrowserNode>;
    getGaps(index: number): number;
    safeReplaceChildren(children: ReadonlyArray<BrowserNode | string>): void;
    removeAt(index: number): void;
    insertAt(child: BrowserNode, index: number): void;
}

const addMethods = (prototype: object, methods: Record<string, unknown>): void => {
    for (const [name, value] of Object.entries(methods)) {
        if (!(name in prototype)) {
            Object.defineProperty(prototype, name, { value, configurable: true, writable: true });
        }
    }
};

const DEFINED_CONVERTER_FLAGS: ReadonlySet<string> = new Set(['A', 'T', 'R', 'D', '-', 'H', 'N']);

interface BrowserCategory extends CategoryToken {
    getAttribute(key: 'config'): Config;
}

const interwikiPatternCache = new WeakMap<readonly string[], RegExp>();

/** 按配置中的跨维基前缀数组引用缓存编译后的前缀匹配正则。 */
const getInterwikiPattern = (interwiki: readonly string[]): RegExp => {
    let pattern = interwikiPatternCache.get(interwiki);
    if (!pattern) {
        pattern = new RegExp(`^(${interwiki.join('|')})\\s*:`, 'iu');
        interwikiPatternCache.set(interwiki, pattern);
    }
    return pattern;
};

/** 给分类链接恢复跨维基前缀，匹配当前解析配置中的别名和空白规则。 */
const prepareCategoryTitles = (sample: CategoryToken): void => {
    const readLink = getBrowserGetter<CategoryToken, CategoryToken['link']>(sample, 'link');
    Object.defineProperty(Object.getPrototypeOf(sample) as object, 'link', {
        configurable: true,
        get(this: BrowserCategory): CategoryToken['link'] {
            const link = readLink.call(this);
            if (!Object.hasOwn(link, 'interwiki')) {
                const { interwiki } = this.getAttribute('config');
                let prefix = '';
                if (interwiki.length > 0) {
                    const target = this.firstChild
                        .toString()
                        .replaceAll('_', ' ')
                        .replace(/^\s*:?\s*/u, '');
                    const match = getInterwikiPattern(interwiki).exec(target);
                    prefix = match?.[1]?.toLowerCase() ?? '';
                }
                link.interwiki = prefix;
            }
            return link;
        },
    });
};

/** 按上游语言转换标记的优先级判断当前转换段是否可见。 */
const resolveConverterFlags = (converter: ConverterToken): Set<string> => {
    const flagNodes = converter.firstChild;
    const variants = flagNodes.getVariantFlags();
    const unknown = flagNodes.getUnknownFlags();
    const flags = new Set([
        ...flagNodes.childNodes
            .map(node => node.text().trim())
            .filter(flag => DEFINED_CONVERTER_FLAGS.has(flag)),
        ...unknown,
    ]);

    if (flags.size === 0 && variants.size === 0) {
        return new Set(['S']);
    }
    for (const flag of ['R', 'N', '-']) {
        if (flags.has(flag)) {
            return new Set([flag]);
        }
    }
    if (flags.has('H')) {
        const hasT = flags.has('T');
        const hasD = flags.has('D');
        return new Set([
            '+',
            'H',
            ...(hasT ? ['T'] : []),
            ...(hasD ? ['D'] : []),
            ...(hasT && hasD ? [] : unknown),
        ]);
    }
    if (variants.size > 0) {
        return new Set([...variants, ...unknown]);
    }
    if (flags.size === 1 && flags.has('T')) {
        flags.add('H');
    }
    if (flags.has('A')) {
        flags.add('+');
        flags.add('S');
    }
    if (flags.has('D')) {
        flags.delete('S');
    }
    return flags;
};

/** 初始化由文档 Worker 私有模块创建的解析器，其配置和节点原型均由该模块独占。 */
export const prepareBrowserParser = (
    parser: typeof Parser,
    config: typeof Parser.config,
): typeof Parser => {
    Object.assign(parser, { config, viewOnly: false });
    const sample = parser.parse(
        "{{Sample|key=value}}\n== '''Text''' -{R|text}- ==\n<br />\n[[Category:Sample]]",
    );
    const nodePrototype = findPrototype(sample, 'parentNode');
    const elementPrototype = findPrototype(sample, 'removeAt') as BrowserElement;
    const template = sample.querySelector('template');
    const quote = sample.querySelector('quote');
    const converter = sample.querySelector('converter');
    const html = sample.querySelector('html');
    const category = sample.querySelector('category');
    if (!template || !quote || !converter || !html || !category) {
        throw new Error('Browser parser compatibility samples could not be parsed.');
    }

    addMethods(nodePrototype, {
        getAncestors(this: BrowserNode): BrowserElement[] {
            const ancestors: BrowserElement[] = [];
            for (let parent = this.parentNode; parent; parent = parent.parentNode) {
                ancestors.push(parent);
            }
            return ancestors;
        },
        remove(this: BrowserNode, ownLine?: boolean): void {
            if (ownLine) {
                throw new Error('The browser parser cannot remove a whole line.');
            }
            this.removeInternal();
        },
    });
    addMethods(elementPrototype, {
        normalize(this: BrowserElement): void {
            // 倒序合并文本，保留分隔符和仅含一个文本节点的容器。
            for (let index = this.childNodes.length - 1; index >= 0; index--) {
                const children = this.childNodes;
                const child = children[index];
                if (
                    child?.type !== 'text' ||
                    children.length === 1 ||
                    this.getGaps(Math.max(0, index - 1))
                ) {
                    continue;
                }
                const previous = children[index - 1];
                if (child.data !== '') {
                    if (previous?.type !== 'text') {
                        continue;
                    }
                    previous.replaceData(previous.data + child.data);
                }
                this.removeAt(index);
                child.setAttribute('parentNode', undefined);
            }
        },
        replaceChildren(this: BrowserElement, ...children: Array<BrowserNode | string>): void {
            this.safeReplaceChildren(children);
        },
        safeReplaceWith(this: BrowserElement, replacement: BrowserElement): void {
            const { parentNode } = this;
            if (!parentNode || this.constructor !== replacement.constructor) {
                throw new Error('Cannot replace a detached node or change its type.');
            }
            const siblings: readonly BrowserNode[] = parentNode.childNodes;
            const index = siblings.indexOf(this);
            if (index < 0) {
                throw new Error('Cannot find the node in its parent.');
            }
            elementPrototype.removeAt.call(parentNode, index);
            elementPrototype.insertAt.call(parentNode, replacement, index);
            this.setAttribute('parentNode', undefined);
        },
    });
    addMethods(Object.getPrototypeOf(template) as object, {
        getAllArgs(this: TranscludeToken): ParameterToken[] {
            const index = this.childNodes.findIndex(child => child.type === 'parameter');
            return index < 0 ? [] : (this.childNodes.slice(index) as ParameterToken[]);
        },
    });
    addMethods(Object.getPrototypeOf(quote) as object, {
        findMatchingQuote(this: QuoteToken, style: 'bold' | 'italic'): QuoteToken | undefined {
            // 标题清理只查找同一行直接兄弟节点中的闭合标记。
            for (let sibling = this.nextSibling; sibling; sibling = sibling.nextSibling) {
                if (sibling.type === 'text') {
                    if (sibling.data.includes('\n')) {
                        break;
                    }
                } else if (sibling.is('quote') && sibling.closing[style] !== undefined) {
                    return sibling.closing[style] ? sibling : undefined;
                }
            }
            return undefined;
        },
    });
    addMethods(Object.getPrototypeOf(converter) as object, {
        getEffectiveFlags(this: ConverterToken): Set<string> {
            return resolveConverterFlags(this);
        },
    });
    prepareBrowserHtmlTags(parser, html);
    prepareCategoryTitles(category);
    return parser;
};
