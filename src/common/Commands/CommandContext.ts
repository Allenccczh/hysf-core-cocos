import type { Command } from "./Command.js";
import { CommandQueueMode } from "./CommandState.js";

// 仅在命令的 onStart 或 onTick 执行期间有效的子命令入队上下文。
export class CommandContext {
    private m_active = true;

    public constructor(
        private readonly m_enqueueHandler: (command: Command, mode: CommandQueueMode) => void,
    ) {}

    // 向当前父命令的子队列加入一个全新子命令。
    public enqueue(command: Command, mode: CommandQueueMode = CommandQueueMode.Sequential): void {
        if (!this.m_active) {
            throw new Error("CommandContext can only be used synchronously inside onStart() or onTick().");
        }
        this.m_enqueueHandler(command, mode);
    }

    // 结束当前回调窗口，防止调用方缓存上下文到异步回调后非法入队。
    public invalidate(): void {
        this.m_active = false;
    }
}
