import type { RuleOptions } from '../core/types.js';

/** 判断值是否为普通键值对象（兼容 `Object.create(null)` 与跨 realm 普通对象）。 */
export const isPlainObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto === null) {
        return true;
    }
    const constructor: unknown = Object.getOwnPropertyDescriptor(proto, 'constructor')?.value;
    return (
        Object.getPrototypeOf(proto) === null &&
        typeof constructor === 'function' &&
        Function.prototype.toString.call(constructor) ===
            Function.prototype.toString.call(Object) &&
        Object.prototype.toString.call(value) === '[object Object]'
    );
};

/** 非法配置的错误信息不依赖该值能否序列化成 JSON。 */
export const describeOptionValue = (value: unknown): string => {
    try {
        return JSON.stringify(value) ?? String(value);
    } catch {
        return typeof value;
    }
};

/** 读取可选布尔配置项，非法值抛出 `TypeError`。 */
export const readBooleanOption = (
    value: unknown,
    field: string,
    ruleId: string,
    fallback: boolean,
): boolean => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value === 'boolean') {
        return value;
    }
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${describeOptionValue(value)}`);
};

/** 读取可选枚举字符串配置项，非法值抛出 `TypeError`。 */
export const readEnumOption = <T extends string>(
    value: unknown,
    field: string,
    ruleId: string,
    allowed: readonly T[],
    fallback: T,
): T => {
    if (value === undefined) {
        return fallback;
    }
    const match = allowed.find(candidate => candidate === value);
    if (match !== undefined) {
        return match;
    }
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${describeOptionValue(value)}`);
};

/** 读取可选整数配置项（要求不小于 `min`），非法值抛出 `TypeError`。 */
export const readIntOption = (
    value: unknown,
    field: string,
    ruleId: string,
    min: number,
    fallback: number,
): number => {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value === 'number' && Number.isInteger(value) && value >= min) {
        return value;
    }
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${describeOptionValue(value)}`);
};

/** 读取可选空行数配置项（仅允许 `0` 或 `1`），非法值抛出 `TypeError`。 */
export const readBlankLineCountOption = (
    value: unknown,
    field: string,
    ruleId: string,
    fallback: 0 | 1,
): 0 | 1 => {
    if (value === undefined) {
        return fallback;
    }
    if (value === 0 || value === 1) {
        return value;
    }
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${describeOptionValue(value)}`);
};

/** 读取执行计划为当前规则预解析的选项，直接调用规则时按同一解析器校验。 */
export const getParsedOptions = <T>(
    parsedOptions: unknown,
    options: RuleOptions,
    parseOptions: (options: RuleOptions) => T,
): T => (parsedOptions as T | undefined) ?? parseOptions(options);
