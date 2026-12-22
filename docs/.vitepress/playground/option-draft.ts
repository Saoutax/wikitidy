import {
    type ConfigurableRuleId,
    type EditableOptions,
    type OptionField,
    optionFields,
} from './option-fields.js';

export interface StringRow {
    readonly key: number;
    value: string;
}

interface MatcherRow extends StringRow {
    kind: 'name' | 'regex';
    flags: string;
}

interface SeparatorRow {
    readonly key: number;
    name: string;
    separators: StringRow[];
}

interface DraftField<Kind extends OptionField['kind']> {
    readonly name: string;
    readonly kind: Kind;
    readonly definition: Extract<OptionField, { kind: Kind }>;
}

type FieldDraft =
    | (DraftField<'choice'> & { value: string })
    | (DraftField<'integer'> & { value: string })
    | (DraftField<'strings'> & { rows: StringRow[] })
    | (DraftField<'matchers'> & { rows: MatcherRow[] })
    | (DraftField<'separator-map'> & { rows: SeparatorRow[] });

export type DraftError =
    | 'integer'
    | 'required'
    | 'prefix'
    | 'separator'
    | 'regex'
    | 'duplicate-template';

type OptionValue =
    | string
    | boolean
    | number
    | ReadonlyArray<string | RegExp>
    | Readonly<Record<string, readonly string[]>>;

type FieldResult = { readonly value?: OptionValue } | { readonly error: DraftError };

export const createOptionDraft = (
    id: ConfigurableRuleId,
    options: EditableOptions | undefined,
    nextKey: () => number,
): FieldDraft[] => {
    const values = new Map<string, unknown>(Object.entries(options ?? {}));
    const stringRow = (value: string): StringRow => ({ key: nextKey(), value });
    return Object.entries<OptionField>(optionFields[id]).map(([name, definition]): FieldDraft => {
        const value = values.get(name);
        let draft: FieldDraft;
        switch (definition.kind) {
            case 'choice':
                draft = {
                    name,
                    definition,
                    kind: 'choice',
                    value: value === undefined ? '' : String(value),
                };
                break;
            case 'integer':
                draft = {
                    name,
                    definition,
                    kind: 'integer',
                    value: value === undefined ? '' : String(value),
                };
                break;
            case 'strings':
                draft = {
                    name,
                    definition,
                    kind: 'strings',
                    rows: ((value ?? []) as string[]).map(stringRow),
                };
                break;
            case 'matchers':
                draft = {
                    name,
                    definition,
                    kind: 'matchers',
                    rows: ((value ?? []) as ReadonlyArray<string | RegExp>).map(matcher =>
                        typeof matcher === 'string'
                            ? { ...stringRow(matcher), kind: 'name', flags: '' }
                            : { ...stringRow(matcher.source), kind: 'regex', flags: matcher.flags },
                    ),
                };
                break;
            case 'separator-map':
                draft = {
                    name,
                    definition,
                    kind: 'separator-map',
                    rows: Object.entries((value ?? {}) as Record<string, string | string[]>).map(
                        ([template, separators]) => ({
                            key: nextKey(),
                            name: template,
                            separators: (typeof separators === 'string'
                                ? [separators]
                                : separators
                            ).map(stringRow),
                        }),
                    ),
                };
                break;
        }
        return draft;
    });
};

const isSeparator = (value: string): boolean => value !== '' && !/[\s=|]/u.test(value);

const readStrings = (field: Extract<FieldDraft, { kind: 'strings' }>): FieldResult => {
    const values = field.rows.map(({ value }) => value);
    if (values.length === 0) {
        return {};
    }
    if (field.definition.separator) {
        return values.every(isSeparator) ? { value: values } : { error: 'separator' };
    }
    const prefixes = values.map(value => value.trim());
    return prefixes.every(value => value && !value.includes(':'))
        ? { value: prefixes }
        : { error: 'prefix' };
};

const readMatchers = (rows: readonly MatcherRow[]): FieldResult => {
    if (rows.length === 0) {
        return {};
    }
    const matchers: Array<string | RegExp> = [];
    for (const row of rows) {
        if (row.kind === 'name') {
            const name = row.value.trim();
            if (!name) {
                return { error: 'required' };
            }
            matchers.push(name);
            continue;
        }
        if (!row.value) {
            return { error: 'required' };
        }
        try {
            matchers.push(new RegExp(row.value, row.flags));
        } catch {
            return { error: 'regex' };
        }
    }
    return { value: matchers };
};

const readSeparatorMap = (rows: readonly SeparatorRow[]): FieldResult => {
    if (rows.length === 0) {
        return {};
    }
    const entries = new Map<string, string[]>();
    for (const row of rows) {
        const name = row.name.trim();
        if (!name) {
            return { error: 'required' };
        }
        if (entries.has(name)) {
            return { error: 'duplicate-template' };
        }
        const separators = row.separators.map(({ value }) => value);
        if (!separators.every(isSeparator)) {
            return { error: 'separator' };
        }
        entries.set(name, separators);
    }
    return { value: Object.fromEntries(entries) };
};

const readField = (field: FieldDraft): FieldResult => {
    let result: FieldResult;
    switch (field.kind) {
        case 'strings':
            result = readStrings(field);
            break;
        case 'matchers':
            result = readMatchers(field.rows);
            break;
        case 'separator-map':
            result = readSeparatorMap(field.rows);
            break;
        case 'choice':
            result = {
                value: field.definition.choices.find(option => String(option.value) === field.value)
                    ?.value,
            };
            break;
        case 'integer': {
            const { value, definition } = field;
            if (!value) {
                result = {};
                break;
            }
            const number = Number(value);
            result =
                !/^\d+$/u.test(value) || !Number.isSafeInteger(number) || number < definition.min
                    ? { error: 'integer' }
                    : { value: number };
            break;
        }
    }
    return result;
};

export const readOptionDraft = (
    fields: readonly FieldDraft[],
): {
    readonly options?: EditableOptions;
    readonly errors: Readonly<Partial<Record<string, DraftError>>>;
} => {
    const errors: Partial<Record<string, DraftError>> = {};
    const options: Record<string, OptionValue> = {};
    for (const field of fields) {
        const result = readField(field);
        if ('error' in result) {
            errors[field.name] = result.error;
        } else if (result.value !== undefined) {
            options[field.name] = result.value;
        }
    }
    return { options: Object.keys(errors).length === 0 ? options : undefined, errors };
};

/** 判重时保留正则与同形字符串的区别。 */
export const optionSignature = (options: EditableOptions): string =>
    JSON.stringify(options, (_key: string, value: unknown) =>
        value instanceof RegExp ? { source: value.source, flags: value.flags } : value,
    );
