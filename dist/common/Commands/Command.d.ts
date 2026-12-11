import { CommandContext } from "./CommandContext.js";
import { CommandQueueMode, CommandState } from "./CommandState.js";
export declare abstract class Command {
    private m_state;
    private m_failure;
    private m_enqueued;
    private m_selfCompleted;
    private m_startedAt;
    private readonly m_sequentialChildren;
    private readonly m_concurrentChildren;
    get state(): CommandState;
    get failure(): unknown;
    get isTerminal(): boolean;
    get hasBeenEnqueued(): boolean;
    protected onStart(_context: CommandContext): void;
    protected abstract onTick(context: CommandContext, deltaTime: number): boolean;
    protected onSucceeded(): void;
    protected onFailed(_error: unknown): void;
    protected onCanceled(): void;
    protected fail(error: unknown): void;
    protected getCommandName(): string;
    markEnqueued(): void;
    enqueueChild(command: Command, mode: CommandQueueMode): void;
    tickInternal(deltaTime: number, pushActive: (command: Command) => void, popActive: (command: Command) => void): {
        done: boolean;
        failed: boolean;
        unhandledError?: unknown;
    };
    cancelInternal(): void;
    private tickChildren;
    private cancelAllChildren;
    private succeedInternal;
    private failInternal;
}
