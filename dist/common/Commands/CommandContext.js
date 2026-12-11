import { CommandQueueMode } from "./CommandState.js";
// 仅在命令的 onStart 或 onTick 执行期间有效的子命令入队上下文。
export class CommandContext {
    constructor(m_enqueueHandler) {
        this.m_enqueueHandler = m_enqueueHandler;
        this.m_active = true;
    }
    // 向当前父命令的子队列加入一个全新子命令。
    enqueue(command, mode = CommandQueueMode.Sequential) {
        if (!this.m_active) {
            throw new Error("CommandContext can only be used synchronously inside onStart() or onTick().");
        }
        this.m_enqueueHandler(command, mode);
    }
    // 结束当前回调窗口，防止调用方缓存上下文到异步回调后非法入队。
    invalidate() {
        this.m_active = false;
    }
}
