export type EventUnsubscribe = () => void;
export type EventHandler<TPayload> = (payload: TPayload) => void;

export interface IEventBus<TEvents extends object = Record<string, unknown>> {
    subscribe<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe;
    once<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe;
    publish<K extends keyof TEvents>(
        event: K,
        ...args: TEvents[K] extends void ? [] : [payload: TEvents[K]]
    ): void;
    clear(): void;
    dispose(): void;
}

interface EventRegistration {
    readonly handler: (payload: unknown) => void;
    active: boolean;
}

// 强类型同步事件总线，支持多实例隔离、令牌精确退订与快照遍历保护。
export class EventBus<TEvents extends object = Record<string, unknown>> implements IEventBus<TEvents> {
    private readonly m_listeners = new Map<keyof TEvents, EventRegistration[]>();
    private m_disposed = false;

    // 查询当前总线是否已释放。
    public get isDisposed(): boolean {
        return this.m_disposed;
    }

    // 订阅指定事件，返回幂等退订函数；同一回调重复订阅形成独立登记。
    public subscribe<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe {
        this.ensureNotDisposed();
        let list = this.m_listeners.get(event);
        if (!list) {
            list = [];
            this.m_listeners.set(event, list);
        }

        const registration: EventRegistration = {
            handler: handler as (payload: unknown) => void,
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
    public once<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe {
        let unsubscribe: EventUnsubscribe = () => {};
        unsubscribe = this.subscribe(event, (payload) => {
            unsubscribe();
            handler(payload);
        });
        return unsubscribe;
    }

    // 按订阅顺序在当前调用栈同步发布事件；发布期修改订阅从下一次发布生效。
    public publish<K extends keyof TEvents>(
        event: K,
        ...args: TEvents[K] extends void ? [] : [payload: TEvents[K]]
    ): void {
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
    public clear(): void {
        for (const list of this.m_listeners.values()) {
            for (const registration of list) {
                registration.active = false;
            }
        }
        this.m_listeners.clear();
    }

    // 释放总线并解除全部剩余订阅；可重复调用，释放后禁止再订阅或发布。
    public dispose(): void {
        if (this.m_disposed) {
            return;
        }
        this.m_disposed = true;
        this.clear();
    }

    private ensureNotDisposed(): void {
        if (this.m_disposed) {
            throw new Error("EventBus has been disposed.");
        }
    }
}
