import type { RuleOptionsMap, TidyOptions } from '../../../src/index.js';
import type { RuleDocMeta } from '../shared/rule-meta.js';
import type { EditableOptions, PlaygroundRuleOptions } from './option-fields.js';

export type PlaygroundRuleId = keyof RuleOptionsMap;

export const playgroundRuleIds = [
    'style/behavior-switch',
    'style/extlink-space',
    'style/heading-blank-lines',
    'style/heading-space',
    'style/list-marker-space',
    'style/max-blank-lines',
    'style/redirect-syntax',
    'style/template-layout',
    'style/template-name',
    'style/trailing-categories',
    'style/trailing-whitespace',
    'style/void-tag-style',
    'lint/blank-alt',
    'lint/charinsert-whitespace',
    'lint/closing-void-tag',
    'lint/duplicate-attribute',
    'lint/inline-table-pipe',
    'lint/invalid-conversion-flag',
    'lint/invalid-image-parameter',
    'lint/invalid-self-closing-tag',
    'lint/misplaced-self-closing-tag',
    'lint/redirect-link-text',
    'lint/self-closing-end-tag',
    'lint/unbalanced-heading-quote',
    'lint/unescaped-query-equal',
    'lint/unnecessary-url-encoding',
    'lint/useless-fragment',
    'lint/wikilink-in-extlink',
    'hygiene/duplicate-category',
    'hygiene/duplicate-image-option',
    'hygiene/duplicate-template-arg',
    'hygiene/redundant-heading-bold',
    'hygiene/redundant-link-pipe',
    'hygiene/redundant-template-prefix',
] as const satisfies readonly PlaygroundRuleId[];

const supported: ReadonlySet<string> = new Set(playgroundRuleIds);

export const isSupportedRule = (id: string): id is PlaygroundRuleId => supported.has(id);

export const getDefaultRuleIds = (rules: readonly RuleDocMeta[]): PlaygroundRuleId[] =>
    rules.flatMap(({ id, zeroConfigEnabled, safety }) =>
        zeroConfigEnabled && safety === 'safe' && isSupportedRule(id) ? [id] : [],
    );

export const getPlaygroundOptions = (
    ids: readonly string[],
    options: PlaygroundRuleOptions = {},
): TidyOptions => {
    const overrides: Readonly<Partial<Record<PlaygroundRuleId, EditableOptions>>> = options;
    const rules = Object.fromEntries(
        ids.map((id) => {
            if (!isSupportedRule(id)) {
                throw new RangeError(`Rule unavailable in the playground: ${id}`);
            }
            const custom = overrides[id];
            return [id, custom ? (['on', custom] as const) : 'on'];
        }),
    );
    return { categories: { style: 'off', lint: 'off', hygiene: 'off' }, rules };
};
