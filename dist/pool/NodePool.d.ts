import type { Node, Prefab } from "cc";
export interface NodePoolOptions {
    /** 最大空闲缓存数量（必须为正整数）；不限制同时借出的活动实例数量。 */
    readonly capacity: number;
    /** 节点被借出并激活后触发的回调，可用于重置组件状态。 */
    readonly onAcquire?: (node: Node) => void;
    /** 节点归还后、停用与缓存/销毁前触发的回调。 */
    readonly onRelease?: (node: Node) => void;
}
export declare class NodePool {
    private readonly m_prefab;
    private readonly m_capacity;
    private readonly m_onAcquire?;
    private readonly m_onRelease?;
    private readonly m_idle;
    private readonly m_active;
    private m_shuttingDown;
    constructor(prefab: Prefab, options: NodePoolOptions);
    get capacity(): number;
    get idleCount(): number;
    get activeCount(): number;
    get isShuttingDown(): boolean;
    prewarm(targetCount: number): void;
    acquire(parent?: Node | null): Node;
    release(node: Node | null | undefined): boolean;
    beginShutdown(): void;
    forgetDestroyedActive(node: Node): boolean;
    private pruneInvalidIdleNodes;
}
