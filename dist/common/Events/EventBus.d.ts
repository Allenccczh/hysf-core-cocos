export type EventUnsubscribe = () => void;
export type EventHandler<TPayload> = (payload: TPayload) => void;
export interface IEventBus<TEvents extends object = Record<string, unknown>> {
    subscribe<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe;
    once<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe;
    publish<K extends keyof TEvents>(event: K, ...args: TEvents[K] extends void ? [] : [payload: TEvents[K]]): void;
    clear(): void;
    dispose(): void;
}
export declare class EventBus<TEvents extends object = Record<string, unknown>> implements IEventBus<TEvents> {
    private readonly m_listeners;
    private m_disposed;
    get isDisposed(): boolean;
    subscribe<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe;
    once<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): EventUnsubscribe;
    publish<K extends keyof TEvents>(event: K, ...args: TEvents[K] extends void ? [] : [payload: TEvents[K]]): void;
    clear(): void;
    dispose(): void;
    private ensureNotDisposed;
}
