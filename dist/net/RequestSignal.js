var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
// 取消上传会话或登录命令时，同步通知在途请求和等待中的重试。
export class RequestController {
    constructor() {
        this.m_listeners = new Set();
        this.m_aborted = false;
    }
    // 查询本次请求是否已经取消。
    get aborted() {
        return this.m_aborted;
    }
    // 注册取消回调。
    addEventListener(_type, listener) {
        this.m_listeners.add(listener);
    }
    // 移除已结束任务的取消回调。
    removeEventListener(_type, listener) {
        this.m_listeners.delete(listener);
    }
    // 终止本次会话的所有请求。
    abort() {
        if (this.m_aborted)
            return;
        this.m_aborted = true;
        for (const listener of this.m_listeners)
            listener();
        this.m_listeners.clear();
    }
}
// 拒绝已取消的任务，避免迟到的结果写入当前状态。
export function checkCanceled(signal) {
    if (signal === null || signal === void 0 ? void 0 : signal.aborted)
        throw new Error("请求已取消。");
}
// 等待传输或 SDK 回调，取消时立即退出并释放监听。
export function waitFor(task, signal, cancel) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!signal)
            return task;
        let abort;
        const canceled = new Promise((_, reject) => {
            abort = () => {
                reject(new Error("请求已取消。"));
                cancel === null || cancel === void 0 ? void 0 : cancel();
            };
            if (signal.aborted)
                abort();
            else
                signal.addEventListener("abort", abort);
        });
        try {
            return yield Promise.race([task, canceled]);
        }
        finally {
            signal.removeEventListener("abort", abort);
        }
    });
}
// 等待下一次重试，取消时同步释放定时器。
export function waitForRetry(ms, signal) {
    let timer;
    const delay = new Promise(resolve => { timer = setTimeout(resolve, ms); });
    return waitFor(delay, signal, () => clearTimeout(timer));
}
