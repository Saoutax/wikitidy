import type Parser from 'wikiparser-node';
import type { Config, HtmlToken } from 'wikiparser-node';
import type { Token } from '../../../src/index.js';
import { getBrowserGetter } from './browser-prototype.js';

/** 补齐 Worker 内三条 HTML 规则用到的标签编辑操作。 */
export const prepareBrowserHtmlTags = (
    parser: typeof Parser,
    sample: HtmlToken,
    configFor: (token: Token) => Config,
): void => {
    const prototype: object = Object.getPrototypeOf(sample);
    const readClosing = getBrowserGetter(sample, 'closing');
    const readSelfClosing = getBrowserGetter(sample, 'selfClosing');
    const serialize = Reflect.get(prototype, 'toString') as (
        this: HtmlToken,
        skip?: boolean,
    ) => string;
    const selfClosing = new WeakMap<HtmlToken, boolean>();

    const parseTag = (source: string, config: Config): HtmlToken => {
        const root = parser.parse(source, false, undefined, config);
        const tag = root.firstChild;
        if (root.childNodes.length !== 1 || !tag?.is('html') || tag.toString() !== source) {
            throw new Error(`Cannot parse the replacement HTML tag: ${source}`);
        }
        return tag;
    };

    Object.defineProperties(prototype, {
        // 上游序列化和标签配对都通过这个公开属性读取自闭合状态。
        selfClosing: {
            configurable: true,
            get(this: HtmlToken): boolean {
                return selfClosing.get(this) ?? readSelfClosing.call(this);
            },
            set(this: HtmlToken, value: boolean) {
                if (value && (this.closing || configFor(this).html[0].includes(this.name))) {
                    throw new Error(`Cannot make <${this.name}> self-closing.`);
                }
                selfClosing.set(this, value);
            },
        },
        closing: {
            configurable: true,
            get(this: HtmlToken): boolean {
                return readClosing.call(this);
            },
            set(this: HtmlToken, value: boolean) {
                if (this.closing === value) {
                    return;
                }
                if (value && (this.selfClosing || configFor(this).html[2].includes(this.name))) {
                    throw new Error(`Cannot make <${this.name}> a closing tag.`);
                }
                // 配对算法也读取私有的闭合状态，因此改用真正的闭合标签节点。
                const source = this.toString();
                const next = value ? `</${source.slice(1)}` : `<${source.slice(2)}`;
                this.safeReplaceWith(parseTag(next, configFor(this)));
            },
        },
        createElement: {
            configurable: true,
            writable: true,
            value(this: HtmlToken, tag: string, options?: { closing?: boolean }): HtmlToken {
                return parseTag(`<${options?.closing ? '/' : ''}${tag}>`, configFor(this));
            },
        },
        replaceTag: {
            configurable: true,
            writable: true,
            value(this: HtmlToken, tag: string): void {
                if (tag.toLowerCase() !== this.name) {
                    throw new Error('The browser parser only supports changing HTML tag case.');
                }
                Object.defineProperty(this, 'toString', {
                    configurable: true,
                    writable: true,
                    value(this: HtmlToken, skip?: boolean): string {
                        return serialize
                            .call(this, skip)
                            .replace(/^(<\/?)[^\s/>]+/u, (_, prefix: string) => `${prefix}${tag}`);
                    },
                });
            },
        },
        after: {
            configurable: true,
            writable: true,
            value(this: HtmlToken, tag: HtmlToken): void {
                const parent = this.parentNode;
                const index = parent?.childNodes.indexOf(this) ?? -1;
                if (!parent || index < 0) {
                    throw new Error('Cannot insert after a detached HTML tag.');
                }
                parent.insertAt(tag, index + 1);
            },
        },
        replaceWith: {
            configurable: true,
            writable: true,
            value(this: HtmlToken, tag: HtmlToken): void {
                this.safeReplaceWith(tag);
            },
        },
    });
};
