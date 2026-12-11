import { Command } from "./Command.js";
import type { CommandContext } from "./CommandContext.js";
export declare class AsyncCommand extends Command {
    private readonly m_task;
    private readonly m_name?;
    private m_completed;
    private m_rejected;
    private m_rejectionError;
    private m_canceled;
    constructor(m_task: (isCanceled: () => boolean) => Promise<void>, m_name?: string | undefined);
    protected getCommandName(): string;
    protected onStart(_context: CommandContext): void;
    protected onTick(_context: CommandContext, _deltaTime: number): boolean;
    protected onCanceled(): void;
}
