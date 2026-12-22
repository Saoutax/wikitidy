/** 判断值是否为普通键值对象（兼容 `Object.create(null)` 与跨 realm 普通对象）。 */
export const isPlainObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto === null) {
        return true;
    }
    return (
        Object.getPrototypeOf(proto) === null &&
        Object.prototype.toString.call(value) === '[object Object]'
    );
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
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${JSON.stringify(value)}`);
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
    if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
        return value as T;
    }
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${JSON.stringify(value)}`);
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
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${JSON.stringify(value)}`);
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
    throw new TypeError(`Invalid "${field}" option for ${ruleId}: ${JSON.stringify(value)}`);
};
