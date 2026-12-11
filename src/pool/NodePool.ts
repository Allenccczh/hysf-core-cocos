import { instantiate, isValid } from "cc";
import type { Node, Prefab } from "cc";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";

export interface NodePoolOptions {
    /** 最大空闲缓存数量（必须为正整数）；不限制同时借出的活动实例数量。 */
    readonly capacity: number;
    /** 节点被借出并激活后触发的回调，可用于重置组件状态。 */
    readonly onAcquire?: (node: Node) => void;
    /** 节点归还后、停用与缓存/销毁前触发的回调。 */
    readonly onRelease?: (node: Node) => void;
}

// 独立的 Prefab 节点实例池：借用外部持有的 Prefab，不负责资源加载与释放。
export class NodePool {
    private readonly m_prefab: Prefab;
    private readonly m_capacity: number;
    private readonly m_onAcquire?: (node: Node) => void;
    private readonly m_onRelease?: (node: Node) => void;
    private readonly m_idle: Node[] = [];
    private readonly m_active = new Set<Node>();
    private m_shuttingDown = false;

    public constructor(prefab: Prefab, options: NodePoolOptions) {
        if (!prefab) {
            throw new Error("NodePool prefab must not be null or undefined.");
        }
        if (!Number.isInteger(options.capacity) || options.capacity <= 0) {
            throw new RangeError(`NodePool capacity must be a positive integer. Received: ${options.capacity}.`);
        }
        this.m_prefab = prefab;
        this.m_capacity = options.capacity;
        this.m_onAcquire = options.onAcquire;
        this.m_onRelease = options.onRelease;
    }

    public get capacity(): number {
        return this.m_capacity;
    }

    public get idleCount(): number {
        return this.m_idle.length;
    }

    public get activeCount(): number {
        return this.m_active.size;
    }

    public get isShuttingDown(): boolean {
        return this.m_shuttingDown;
    }

    // 将空闲缓存补足到 targetCount（范围 0..capacity）；预热不调用 onAcquire/onRelease。
    public prewarm(targetCount: number): void {
        if (this.m_shuttingDown) {
            throw new Error("Cannot prewarm a shutting-down NodePool.");
        }
        if (!Number.isInteger(targetCount) || targetCount < 0 || targetCount > this.m_capacity) {
            throw new RangeError(`Prewarm targetCount must be an integer between 0 and ${this.m_capacity}. Received: ${targetCount}.`);
        }

        this.pruneInvalidIdleNodes();
        while (this.m_idle.length < targetCount) {
            const node = instantiate(this.m_prefab);
            node.removeFromParent();
            node.active = false;
            this.m_idle.push(node);
        }
        CoreLog.log(LogCategory.Pool, `[Core.Pool] prewarm completed. idle=${this.m_idle.length}/${this.m_capacity}.`);
    }

    // 借出一个活动节点；优先复用空闲实例，否则按 Prefab 新建。
    public acquire(parent?: Node | null): Node {
        if (this.m_shuttingDown) {
            throw new Error("Cannot acquire from a shutting-down NodePool.");
        }

        let node: Node | null = null;
        while (this.m_idle.length > 0) {
            const candidate = this.m_idle.pop()!;
            if (isValid(candidate, true)) {
                node = candidate;
                break;
            }
        }

        if (!node) {
            node = instantiate(this.m_prefab);
            CoreLog.log(LogCategory.Pool, "[Core.Pool] instantiate new node.");
        } else {
            CoreLog.log(LogCategory.Pool, `[Core.Pool] reuse idle node. remainingIdle=${this.m_idle.length}.`);
        }

        if (parent) {
            parent.addChild(node);
        }
        node.active = true;
        this.m_active.add(node);

        if (this.m_onAcquire) {
            try {
                this.m_onAcquire(node);
            } catch (error) {
                this.m_active.delete(node);
                node.removeFromParent();
                node.destroy();
                throw error;
            }
        }

        return node;
    }

    // 归还由本池借出的节点；未知或已归还节点返回 false。
    public release(node: Node | null | undefined): boolean {
        if (!node || !this.m_active.has(node)) {
            return false;
        }
        this.m_active.delete(node);

        if (!isValid(node, true)) {
            return true;
        }

        let releaseError: unknown = undefined;
        let hasReleaseError = false;
        try {
            this.m_onRelease?.(node);
        } catch (error) {
            releaseError = error;
            hasReleaseError = true;
        } finally {
            node.removeFromParent();
            node.active = false;
            this.pruneInvalidIdleNodes();
            if (this.m_shuttingDown || this.m_idle.length >= this.m_capacity) {
                node.destroy();
                CoreLog.log(LogCategory.Pool, `[Core.Pool] destroy released node. idle=${this.m_idle.length}/${this.m_capacity}.`);
            } else {
                this.m_idle.push(node);
                CoreLog.log(LogCategory.Pool, `[Core.Pool] cache released node. idle=${this.m_idle.length}/${this.m_capacity}.`);
            }
        }

        if (hasReleaseError) {
            throw releaseError;
        }
        return true;
    }

    // 停止新的获取与预热并销毁全部空闲实例；仍在活动中的实例在归还时销毁。
    public beginShutdown(): void {
        if (this.m_shuttingDown) {
            return;
        }
        this.m_shuttingDown = true;
        const idle = this.m_idle.splice(0, this.m_idle.length);
        for (const node of idle) {
            if (isValid(node, true)) {
                node.destroy();
            }
        }
        CoreLog.log(LogCategory.Pool, `[Core.Pool] beginShutdown. activeRemaining=${this.m_active.size}.`);
    }

    // 补偿路径：解除对已被外部直接销毁的活动实例的跟踪，不触发 onRelease。
    public forgetDestroyedActive(node: Node): boolean {
        return this.m_active.delete(node);
    }

    private pruneInvalidIdleNodes(): void {
        for (let i = this.m_idle.length - 1; i >= 0; i--) {
            if (!isValid(this.m_idle[i], true)) {
                this.m_idle.splice(i, 1);
            }
        }
    }
}
