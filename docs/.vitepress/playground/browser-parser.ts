import type Parser from 'wikiparser-node';
import type {
    CategoryToken,
    Config,
    ConfigData,
    ConverterToken,
    ParameterToken,
    QuoteToken,
    TranscludeToken,
} from 'wikiparser-node';
import type { Token } from '../../../src/index.js';
import type { AstChild } from '../../../src/utils/ast.js';
import { prepareBrowserHtmlTags } from './browser-html-tags.js';
import { findPrototype, getBrowserGetter } from './browser-prototype.js';

interface BrowserNode {
    readonly parentNode?: BrowserElement;
}

interface BrowserElement extends BrowserNode {
    readonly childNodes: ReadonlyArray<AstChild & BrowserNode>;
    getRelativeIndex(index: number): number;
    json: Token['json'];
    removeAt(index: number): void;
    insertAt(child: BrowserNode | string, index?: number): void;
}

const addMethods = (prototype: object, methods: Record<string, unknown>): void => {
    for (const [name, value] of Object.entries(methods)) {
        if (!(name in prototype)) {
            Object.defineProperty(prototype, name, { value, configurable: true, writable: true });
        }
    }
};

const DEFINED_CONVERTER_FLAGS: ReadonlySet<string> = new Set(['A', 'T', 'R', 'D', '-', 'H', 'N']);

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
const prepareCategoryTitles = (
    sample: CategoryToken,
    configFor: (token: Token) => Config,
): void => {
    const readLink = getBrowserGetter(sample, 'link');
    Object.defineProperty(Object.getPrototypeOf(sample) as object, 'link', {
        configurable: true,
        get(this: CategoryToken): CategoryToken['link'] {
            const link = readLink.call(this);
            if (!Object.hasOwn(link, 'interwiki')) {
                const { interwiki } = configFor(this);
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
    const rootConfigs = new WeakMap<Token, Config>();
    const parse = parser.parse.bind(parser);
    type MaxStage = Parameters<typeof Parser.parse>[3];
    parser.parse = (
        source: string,
        ...args:
            | [include?: boolean, stage?: MaxStage, config?: ConfigData, page?: string]
            | [page: string, include?: boolean, stage?: MaxStage, config?: ConfigData]
    ): Token => {
        const siteConfig = parser.getConfig(typeof args[0] === 'string' ? args[3] : args[2]);
        const root =
            typeof args[0] === 'string'
                ? parse(source, args[0], args[1], args[2], siteConfig)
                : parse(source, args[0], args[1], siteConfig, args[3]);
        rootConfigs.set(root, siteConfig);
        return root;
    };
    const configFor = (token: Token): Config =>
        rootConfigs.get(token.getRootNode()) ?? parser.getConfig();
    const sample = parser.parse(
        "{{Sample|key=value}}\n== '''Text''' -{R|text}- ==\n<br />\n[[Category:Sample]]",
    );
    const nodePrototype = findPrototype(sample, 'parentNode');
    const readParentNode = getBrowserGetter<BrowserNode, 'parentNode'>(sample, 'parentNode');
    const detachedParent = {
        configurable: true,
        get(this: BrowserNode): BrowserElement | undefined {
            // 浏览器版移除子节点后可能仍保留父引用，只有仍在子节点列表中才视为连接。
            const parent = readParentNode.call(this);
            const siblings: readonly BrowserNode[] | undefined = parent?.childNodes;
            if (!siblings?.includes(this)) {
                return undefined;
            }
            // 重新插入后恢复由原始 getter 读取父节点。
            Reflect.deleteProperty(this, 'parentNode');
            return parent;
        },
    };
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
            const { parentNode } = this;
            if (!parentNode) {
                return;
            }
            const siblings: readonly BrowserNode[] = parentNode.childNodes;
            const index = siblings.indexOf(this);
            if (index >= 0) {
                parentNode.removeAt(index);
            }
        },
    });
    addMethods(elementPrototype, {
        normalize(this: BrowserElement): void {
            // 倒序合并文本，保留分隔符和仅含一个文本节点的容器。
            let sourcePositions: ReturnType<Token['json']>['childNodes'];
            for (let index = this.childNodes.length - 1; index >= 0; index--) {
                const children = this.childNodes;
                const child = children[index];
                if (child?.type !== 'text' || children.length === 1) {
                    continue;
                }
                const previous = children[index - 1];
                if (child.data !== '' && previous?.type !== 'text') {
                    continue;
                }
                if (index === 0) {
                    // 后续节点可能已被移除，重新检查当前首对节点的位置。
                    if (this.getRelativeIndex(1) - this.getRelativeIndex(0) !== child.data.length) {
                        continue;
                    }
                } else {
                    // 倒序编辑不会改变尚未处理节点的起始位置或其前一节点的结束位置。
                    sourcePositions ??= this.json(undefined, 1).childNodes;
                    const left = sourcePositions?.[index - 1];
                    const right = sourcePositions?.[index];
                    if (!left || !right || left.range[1] !== right.range[0]) {
                        continue;
                    }
                }
                if (child.data !== '' && previous?.type === 'text') {
                    previous.replaceData(previous.data + child.data);
                }
                this.removeAt(index);
                Object.defineProperty(child, 'parentNode', detachedParent);
            }
        },
        replaceChildren(this: BrowserElement, ...children: Array<BrowserNode | string>): void {
            for (let index = this.childNodes.length - 1; index >= 0; index--) {
                this.removeAt(index);
            }
            for (const child of children) {
                this.insertAt(child);
            }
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
            Object.defineProperty(this, 'parentNode', detachedParent);
        },
    });
    addMethods(Object.getPrototypeOf(template) as object, {
        getAllArgs(this: TranscludeToken): ParameterToken[] {
            return this.childNodes.filter(child => child.type === 'parameter');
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
    prepareBrowserHtmlTags(parser, html, configFor);
    prepareCategoryTitles(category, configFor);
    return parser;
};
