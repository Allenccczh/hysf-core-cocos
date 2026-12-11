// 为纯 TypeScript 服务提供显式工厂与安全清理的单例基类。
export class Singleton {
    constructor() { }
    // 取得或创建当前派生类的唯一实例。
    static getInstance() {
        if (this.m_instance === undefined) {
            const Ctor = this;
            Ctor.m_instance = new Ctor();
        }
        return this.m_instance;
    }
    // 仅查询已存在的实例，不触发惰性创建。
    static getExistingInstance() {
        var _a;
        return (_a = this.m_instance) !== null && _a !== void 0 ? _a : null;
    }
    // 清空实例槽；传入 expected 时仅在引用匹配时清空并返回 true。
    static clearInstance(expected) {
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
