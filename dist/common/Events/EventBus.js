// 强类型同步事件总线，支持多实例隔离、令牌精确退订与快照遍历保护。
export class EventBus {
    constructor() {
        this.m_listeners = new Map();
        this.m_disposed = false;
    }
    // 查询当前总线是否已释放。
    get isDisposed() {
        return this.m_disposed;
    }
    // 订阅指定事件，返回幂等退订函数；同一回调重复订阅形成独立登记。
    subscribe(event, handler) {
        this.ensureNotDisposed();
        let list = this.m_listeners.get(event);
        if (!list) {
            list = [];
            this.m_listeners.set(event, list);
        }
        const registration = {
            handler: handler,
            active: true,
        };
        list.push(registration);
        return () => {
            if (!registration.active) {
                return;
            }
            registration.active = false;
            const currentList = this.m_listeners.get(event);
            if (!currentList) {
                return;
            }
            const index = currentList.indexOf(registration);
            if (index >= 0) {
                currentList.splice(index, 1);
            }
            if (currentList.length === 0) {
                this.m_listeners.delete(event);
            }
        };
    }
    // 订阅一次性事件，首次收到消息时自动退订。
    once(event, handler) {
        let unsubscribe = () => { };
        unsubscribe = this.subscribe(event, (payload) => {
            unsubscribe();
            handler(payload);
        });
        return unsubscribe;
    }
    // 按订阅顺序在当前调用栈同步发布事件；发布期修改订阅从下一次发布生效。
    publish(event, ...args) {
        this.ensureNotDisposed();
        const list = this.m_listeners.get(event);
        if (!list || list.length === 0) {
            return;
        }
        const snapshot = [...list];
        const payload = args[0];
        for (const registration of snapshot) {
            registration.handler(payload);
        }
    }
    // 清空当前所有订阅登记，不释放总线本身。
    clear() {
        for (const list of this.m_listeners.values()) {
            for (const registration of list) {
                registration.active = false;
            }
        }
        this.m_listeners.clear();
    }
    // 释放总线并解除全部剩余订阅；可重复调用，释放后禁止再订阅或发布。
    dispose() {
        if (this.m_disposed) {
            return;
        }
        this.m_disposed = true;
        this.clear();
    }
    ensureNotDisposed() {
        if (this.m_disposed) {
            throw new Error("EventBus has been disposed.");
        }
    }
}
