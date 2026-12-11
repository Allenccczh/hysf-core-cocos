export type SingletonClass<T> = {
    prototype: T;
    m_instance?: T;
};

// 为纯 TypeScript 服务提供显式工厂与安全清理的单例基类。
export abstract class Singleton {
    protected constructor() {}

    // 取得或创建当前派生类的唯一实例。
    public static getInstance<T>(this: SingletonClass<T>): T {
        if (this.m_instance === undefined) {
            const Ctor = this as unknown as { new (): T; m_instance?: T };
            Ctor.m_instance = new Ctor();
        }
        return this.m_instance as T;
    }

    // 仅查询已存在的实例，不触发惰性创建。
    public static getExistingInstance<T>(this: SingletonClass<T>): T | null {
        return this.m_instance ?? null;
    }

    // 清空实例槽；传入 expected 时仅在引用匹配时清空并返回 true。
    public static clearInstance<T>(this: SingletonClass<T>, expected?: T): boolean {
        if (this.m_instance === undefined) {
            return false;
        }
        if (expected !== undefined && this.m_instance !== expected) {
            return false;
        }
        delete this.m_instance;
        return true;
    }
}
