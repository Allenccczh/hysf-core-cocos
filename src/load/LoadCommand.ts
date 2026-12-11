import { Command } from "../common/Commands/Command.js";
import type { CommandContext } from "../common/Commands/CommandContext.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";

export interface LoadCommandOptions {
    /** 本步骤在加载批次中的权重（必须为有限正数，默认 1）。 */
    weight?: number;
    /** 供加载界面展示的状态提示文案。 */
    statusText?: string;
    /** 可选诊断名称。 */
    name?: string;
}

export type LoadProgressReporter = (progress: number, statusText?: string) => void;

// 带权重与连续进度（0..1）的加载步骤基类，继承自五状态 Command。
export abstract class LoadCommand extends Command {
    private readonly m_weight: number;
    private readonly m_customName?: string;
    private m_progress = 0;
    private m_statusText: string;

    protected constructor(weight = 1, statusText = "", name?: string) {
        super();
        if (!Number.isFinite(weight) || weight <= 0) {
            throw new RangeError(`LoadCommand weight must be a finite positive number. Received: ${weight}.`);
        }
        this.m_weight = weight;
        this.m_statusText = statusText;
        this.m_customName = name;
    }

    // 返回本步骤权重。
    public get weight(): number {
        return this.m_weight;
    }

    // 返回当前步骤进度，范围为 0..1。
    public get progress(): number {
        return this.m_progress;
    }

    // 返回按权重换算的进度贡献值。
    public get weightedProgress(): number {
        return this.m_progress * this.m_weight;
    }

    // 返回当前步骤的展示状态文本。
    public get statusText(): string {
        return this.m_statusText;
    }

    protected override getCommandName(): string {
        return this.m_customName ?? super.getCommandName();
    }

    // 更新本步骤内部进度（自动夹紧到 0..1）。
    protected setProgress(value: number): void {
        if (!Number.isFinite(value)) {
            return;
        }
        this.m_progress = Math.max(0, Math.min(1, value));
    }

    // 更新本步骤状态文本。
    protected setStatusText(text: string): void {
        this.m_statusText = text;
    }

    protected override onStart(context: CommandContext): void {
        CoreLog.log(LogCategory.Load, `[Core.Load] ${this.getCommandName()} start.`, this.m_statusText);
        this.onLoadStart(context);
    }

    protected override onSucceeded(): void {
        this.m_progress = 1;
        CoreLog.log(LogCategory.Load, `[Core.Load] ${this.getCommandName()} succeeded.`);
        this.onLoadSucceeded();
    }

    protected override onFailed(error: unknown): void {
        CoreLog.warn(LogCategory.Load, `[Core.Load] ${this.getCommandName()} failed.`, error);
        this.onLoadFailed(error);
    }

    protected override onCanceled(): void {
        CoreLog.log(LogCategory.Load, `[Core.Load] ${this.getCommandName()} canceled.`);
        this.onLoadCanceled();
    }

    // 派生类可覆盖的加载生命周期钩子。
    protected onLoadStart(_context: CommandContext): void {}
    protected onLoadSucceeded(): void {}
    protected onLoadFailed(_error: unknown): void {}
    protected onLoadCanceled(): void {}
}

// 将 Promise 异步任务包装为带权重与连续进度上报的 LoadCommand。
export class AsyncLoadCommand extends LoadCommand {
    private m_completed = false;
    private m_rejected = false;
    private m_rejectionError: unknown = undefined;
    private m_canceled = false;

    public constructor(
        private readonly m_task: (report: LoadProgressReporter, isCanceled: () => boolean) => Promise<void>,
        options: LoadCommandOptions = {},
    ) {
        super(options.weight ?? 1, options.statusText ?? "", options.name);
    }

    protected override onLoadStart(_context: CommandContext): void {
        const report: LoadProgressReporter = (progress, statusText) => {
            if (this.m_canceled) {
                return;
            }
            this.setProgress(progress);
            if (statusText !== undefined) {
                this.setStatusText(statusText);
            }
        };

        void Promise.resolve()
            .then(() => this.m_task(report, () => this.m_canceled))
            .then(
                () => {
                    if (!this.m_canceled) {
                        this.setProgress(1);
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

    protected override onLoadCanceled(): void {
        this.m_canceled = true;
    }
}
