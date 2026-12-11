import { Command } from "./Command.js";
// 将 Promise 异步任务包装为帧驱动 Command，自动衔接成功、失败与取消状态。
export class AsyncCommand extends Command {
    constructor(m_task, m_name) {
        super();
        this.m_task = m_task;
        this.m_name = m_name;
        this.m_completed = false;
        this.m_rejected = false;
        this.m_rejectionError = undefined;
        this.m_canceled = false;
    }
    getCommandName() {
        var _a;
        return (_a = this.m_name) !== null && _a !== void 0 ? _a : super.getCommandName();
    }
    onStart(_context) {
        void Promise.resolve()
            .then(() => this.m_task(() => this.m_canceled))
            .then(() => {
            if (!this.m_canceled) {
                this.m_completed = true;
            }
        }, (error) => {
            if (!this.m_canceled) {
                this.m_rejected = true;
                this.m_rejectionError = error;
            }
        });
    }
    onTick(_context, _deltaTime) {
        if (this.m_rejected) {
            this.fail(this.m_rejectionError);
            return false;
        }
        return this.m_completed;
    }
    onCanceled() {
        this.m_canceled = true;
    }
}
