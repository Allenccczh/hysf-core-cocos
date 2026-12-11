import { Command } from "./Command.js";
import type { CommandContext } from "./CommandContext.js";

// 将 Promise 异步任务包装为帧驱动 Command，自动衔接成功、失败与取消状态。
export class AsyncCommand extends Command {
    private m_completed = false;
    private m_rejected = false;
    private m_rejectionError: unknown = undefined;
    private m_canceled = false;

    public constructor(
        private readonly m_task: (isCanceled: () => boolean) => Promise<void>,
        private readonly m_name?: string,
    ) {
        super();
    }

    protected override getCommandName(): string {
        return this.m_name ?? super.getCommandName();
    }

    protected override onStart(_context: CommandContext): void {
        void Promise.resolve()
            .then(() => this.m_task(() => this.m_canceled))
            .then(
                () => {
                    if (!this.m_canceled) {
                        this.m_completed = true;
                    }
                },
                (error) => {
                    if (!this.m_canceled) {
                        this.m_rejected = true;
                        this.m_rejectionError = error;
                    }
                },
            );
    }

    protected override onTick(_context: CommandContext, _deltaTime: number): boolean {
        if (this.m_rejected) {
            this.fail(this.m_rejectionError);
            return false;
        }
        return this.m_completed;
    }

    protected override onCanceled(): void {
        this.m_canceled = true;
    }
}
