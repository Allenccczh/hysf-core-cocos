import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import type { RequestSignal } from "../net/RequestSignal.js";
import { requestServerSuccess } from "../net/ShortConnect.js";

export interface CloudSession {
    readonly playerID: number;
    readonly signal: RequestSignal;
}

// 每个模块独立串行上传，保留每次写入的请求快照，只有成功回包才能确认。
export class CloudUploadQueue<T extends object> {
    private readonly m_pending: T[] = [];

    // 会话取消时丢弃队列，正在传输的请求由网络层取消。
    public constructor(
        private readonly m_session: CloudSession,
        private readonly m_path: string,
        private readonly m_canSend: (request: T) => boolean,
        private readonly m_confirm: (request: T) => void,
    ) {
        m_session.signal.addEventListener("abort", () => { this.m_pending.length = 0; });
    }

    // 保留队首直到完成，保证同一时刻只有一个消费者。
    public enqueue(request: T): void {
        if (this.m_session.signal.aborted) return;
        if (this.m_pending.push(request) === 1) void this.drainAsync();
    }

    // 每项额外重试三次，失败后继续处理下一项。
    private async drainAsync(): Promise<void> {
        const { playerID, signal } = this.m_session;
        while (!signal.aborted && this.m_pending.length) {
            const request = this.m_pending[0];
            try {
                if (this.m_canSend(request)) {
                    await requestServerSuccess({ playerID, ...request }, this.m_path, 3, signal, 2000);
                    if (signal.aborted) return;
                    this.m_confirm(request);
                }
            } catch (error) {
                if (signal.aborted) return;
                CoreLog.warn(LogCategory.Save, `[CloudSave] ${this.m_path} 上传失败，保留本地数据。`, error);
            }
            this.m_pending.shift();
        }
    }
}
