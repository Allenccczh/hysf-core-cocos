import { CommandState } from "../common/Commands/CommandState.js";
import { CoreLog } from "../log/CoreLog.js";
import type { LogCategory } from "../log/LogCategory.js";
import { AsyncLoadCommand } from "./LoadCommand.js";

// 复用异步加载命令的进度、失败和取消处理，仅在成功后公开结果。
export abstract class ResultLoadCommand<T> extends AsyncLoadCommand {
    private m_result?: T;

    // 登记步骤权重，并在首次调度时执行异步任务。
    protected constructor(
        private readonly m_category: LogCategory, private readonly m_name: string,
        private readonly m_label: string, weight: number, task: (isCanceled: () => boolean) => Promise<T>,
    ) {
        super(async (_report, isCanceled) => {
            if (isCanceled()) return;
            CoreLog.log(m_category, `[${m_name}] 开始${m_label}。`);
            const result = await task(isCanceled);
            if (!isCanceled()) this.m_result = result;
        }, { weight, statusText: m_label, name: m_name });
    }

    // 获取已成功完成的当前批次结果。
    public get result(): T | undefined {
        return this.state === CommandState.Succeeded ? this.m_result : undefined;
    }

    // 记录步骤完成状态。
    protected override onLoadSucceeded(): void {
        CoreLog.log(this.m_category, `[${this.m_name}] ${this.m_label}完成。`);
    }

    // 记录失败阶段，不输出登录响应。
    protected override onLoadFailed(error: unknown): void {
        const code = (error as { code?: unknown } | null)?.code;
        const reason = typeof code === "number" ? `code=${code}` : error instanceof Error ? error.name : "异常";
        CoreLog.warn(this.m_category, `[${this.m_name}] ${this.m_label}失败，${reason}。`);
    }

    // 取消任务并阻止迟到结果覆盖命令状态。
    protected override onLoadCanceled(): void {
        super.onLoadCanceled();
        this.m_result = undefined;
        this.setProgress(0);
        CoreLog.log(this.m_category, `[${this.m_name}] ${this.m_label}已取消。`);
    }
}
