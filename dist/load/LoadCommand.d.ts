import { Command } from "../common/Commands/Command.js";
import type { CommandContext } from "../common/Commands/CommandContext.js";
export interface LoadCommandOptions {
    /** 本步骤在加载批次中的权重（必须为有限正数，默认 1）。 */
    weight?: number;
    /** 供加载界面展示的状态提示文案。 */
    statusText?: string;
    /** 可选诊断名称。 */
    name?: string;
}
export type LoadProgressReporter = (progress: number, statusText?: string) => void;
export declare abstract class LoadCommand extends Command {
    private readonly m_weight;
    private readonly m_customName?;
    private m_progress;
    private m_statusText;
    protected constructor(weight?: number, statusText?: string, name?: string);
    get weight(): number;
    get progress(): number;
    get weightedProgress(): number;
    get statusText(): string;
    protected getCommandName(): string;
    protected setProgress(value: number): void;
    protected setStatusText(text: string): void;
    protected onStart(context: CommandContext): void;
    protected onSucceeded(): void;
    protected onFailed(error: unknown): void;
    protected onCanceled(): void;
    protected onLoadStart(_context: CommandContext): void;
    protected onLoadSucceeded(): void;
    protected onLoadFailed(_error: unknown): void;
    protected onLoadCanceled(): void;
}
export declare class AsyncLoadCommand extends LoadCommand {
    private readonly m_task;
    private m_completed;
    private m_rejected;
    private m_rejectionError;
    private m_canceled;
    constructor(m_task: (report: LoadProgressReporter, isCanceled: () => boolean) => Promise<void>, options?: LoadCommandOptions);
    protected onLoadStart(_context: CommandContext): void;
    protected onTick(_context: CommandContext, _deltaTime: number): boolean;
    protected onLoadCanceled(): void;
}
