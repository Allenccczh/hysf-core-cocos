var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { requestServerSuccess } from "../net/ShortConnect.js";
// 每个模块独立串行上传，保留每次写入的请求快照，只有成功回包才能确认。
export class CloudUploadQueue {
    // 会话取消时丢弃队列，正在传输的请求由网络层取消。
    constructor(m_session, m_path, m_canSend, m_confirm) {
        this.m_session = m_session;
        this.m_path = m_path;
        this.m_canSend = m_canSend;
        this.m_confirm = m_confirm;
        this.m_pending = [];
        m_session.signal.addEventListener("abort", () => { this.m_pending.length = 0; });
    }
    // 保留队首直到完成，保证同一时刻只有一个消费者。
    enqueue(request) {
        if (this.m_session.signal.aborted)
            return;
        if (this.m_pending.push(request) === 1)
            void this.drainAsync();
    }
    // 每项额外重试三次，失败后继续处理下一项。
    drainAsync() {
        return __awaiter(this, void 0, void 0, function* () {
            const { playerID, signal } = this.m_session;
            while (!signal.aborted && this.m_pending.length) {
                const request = this.m_pending[0];
                try {
                    if (this.m_canSend(request)) {
                        yield requestServerSuccess(Object.assign({ playerID }, request), this.m_path, 3, signal, 2000);
                        if (signal.aborted)
                            return;
                        this.m_confirm(request);
                    }
                }
                catch (error) {
                    if (signal.aborted)
                        return;
                    CoreLog.warn(LogCategory.Save, `[CloudSave] ${this.m_path} 上传失败，保留本地数据。`, error);
                }
                this.m_pending.shift();
            }
        });
    }
}
