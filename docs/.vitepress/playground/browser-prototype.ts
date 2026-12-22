/** 从已解析的示例节点定位实际持有属性的原型。 */
export const findPrototype = (sample: object, key: string): object => {
    let prototype: object | null = Object.getPrototypeOf(sample);
    while (prototype !== null) {
        if (Object.hasOwn(prototype, key)) {
            return prototype;
        }
        prototype = Object.getPrototypeOf(prototype);
    }
    throw new Error(`Browser parser API unavailable: ${key}`);
};

/** 保存原始 getter，兼容层可在对应节点上调用它。 */
export const getBrowserGetter = <T extends object, Key extends keyof T & string>(
    sample: T,
    key: Key,
): ((this: T) => T[Key]) => {
    const descriptor: { readonly get?: (this: T) => T[Key] } | undefined =
        Object.getOwnPropertyDescriptor(findPrototype(sample, key), key);
    const getter = descriptor?.get;
    if (!getter) {
        throw new Error(`Browser parser getter unavailable: ${key}`);
    }
    return getter;
};
