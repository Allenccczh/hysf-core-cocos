// 只依赖 AbortSignal 的取消通知，小游戏无需提供浏览器的 AbortController。
export interface RequestSignal {
    readonly aborted: boolean;
    addEventListener(type: "abort", listener: () => void): void;
    removeEventListener(type: "abort", listener: () => void): void;
}

// 取消上传会话或登录命令时，同步通知在途请求和等待中的重试。
export class RequestController implements RequestSignal {
    private readonly m_listeners = new Set<() => void>();
    private m_aborted = false;

    // 查询本次请求是否已经取消。
    public get aborted(): boolean {
        return this.m_aborted;
    }

    // 注册取消回调。
    public addEventListener(_type: "abort", listener: () => void): void {
        this.m_listeners.add(listener);
    }

    // 移除已结束任务的取消回调。
    public removeEventListener(_type: "abort", listener: () => void): void {
        this.m_listeners.delete(listener);
    }

    // 终止本次会话的所有请求。
    public abort(): void {
        if (this.m_aborted) return;
        this.m_aborted = true;
        for (const listener of this.m_listeners) listener();
        this.m_listeners.clear();
    }
}

// 拒绝已取消的任务，避免迟到的结果写入当前状态。
export function checkCanceled(signal?: RequestSignal): void {
    if (signal?.aborted) throw new Error("请求已取消。");
}

// 等待传输或 SDK 回调，取消时立即退出并释放监听。
export async function waitFor<T>(task: Promise<T>, signal?: RequestSignal, cancel?: () => void): Promise<T> {
    if (!signal) return task;
    let abort: () => void;
    const canceled = new Promise<never>((_, reject) => {
        abort = () => {
            reject(new Error("请求已取消。"));
            cancel?.();
        };
        if (signal.aborted) abort();
        else signal.addEventListener("abort", abort);
    });
    try {
        return await Promise.race([task, canceled]);
    } finally {
        signal.removeEventListener("abort", abort!);
    }
}

// 等待下一次重试，取消时同步释放定时器。
export function waitForRetry(ms: number, signal?: RequestSignal): Promise<void> {
    let timer: ReturnType<typeof setTimeout>;
    const delay = new Promise<void>(resolve => { timer = setTimeout(resolve, ms); });
    return waitFor(delay, signal, () => clearTimeout(timer));
}
