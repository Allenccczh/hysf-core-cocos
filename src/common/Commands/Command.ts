import { CoreLog } from "../../log/CoreLog.js";
import { LogCategory } from "../../log/LogCategory.js";
import { CommandContext } from "./CommandContext.js";
import { CommandQueueMode, CommandState } from "./CommandState.js";

// 一次性帧驱动命令基类，具备明确五状态机、子命令管理与失败/取消语义。
export abstract class Command {
    private m_state: CommandState = CommandState.Created;
    private m_failure: unknown = undefined;
    private m_enqueued = false;
    private m_selfCompleted = false;
    private m_startedAt = 0;
    private readonly m_sequentialChildren: Command[] = [];
    private readonly m_concurrentChildren: Command[] = [];

    // 查询当前命令所处状态。
    public get state(): CommandState {
        return this.m_state;
    }

    // 当命令处于 Failed 状态时返回失败原因。
    public get failure(): unknown {
        return this.m_failure;
    }

    // 指示命令是否已进入终态（Succeeded / Failed / Canceled）。
    public get isTerminal(): boolean {
        return this.m_state === CommandState.Succeeded
            || this.m_state === CommandState.Failed
            || this.m_state === CommandState.Canceled;
    }

    // 指示当前实例是否已被调度器接受入队过。
    public get hasBeenEnqueued(): boolean {
        return this.m_enqueued;
    }

    // 派生类可覆盖，在首次执行时初始化运行状态或登记子命令。
    protected onStart(_context: CommandContext): void {}

    // 派生类必须实现；返回 true 表示自身逻辑完成（仍会等待所有子命令完成）。
    protected abstract onTick(context: CommandContext, deltaTime: number): boolean;

    // 命令自身及全部子命令成功后触发。
    protected onSucceeded(): void {}

    // 命令失败后触发。
    protected onFailed(_error: unknown): void {}

    // 命令取消后触发；可能在尚未执行 onStart 时被调用。
    protected onCanceled(): void {}

    // 派生类在运行中调用，将已知业务失败交由命令系统处理并取消剩余同级命令。
    protected fail(error: unknown): void {
        if (this.m_state !== CommandState.Running) {
            throw new Error(`Command.fail() can only be called while Running (current state: ${this.m_state}).`);
        }
        this.m_failure = error ?? new Error(`${this.getCommandName()} failed.`);
    }

    protected getCommandName(): string {
        return this.constructor.name || "AnonymousCommand";
    }

    // 以下方法由 CommandScheduler 内部驱动。
    public markEnqueued(): void {
        if (this.m_enqueued) {
            throw new Error(`Command instance ${this.getCommandName()} has already been enqueued.`);
        }
        this.m_enqueued = true;
    }

    public enqueueChild(command: Command, mode: CommandQueueMode): void {
        if (this.isTerminal) {
            throw new Error(`Cannot enqueue child command on terminal command ${this.getCommandName()}.`);
        }
        if (mode !== CommandQueueMode.Sequential && mode !== CommandQueueMode.Concurrent) {
            throw new Error(`Unsupported CommandQueueMode: ${String(mode)}.`);
        }
        command.markEnqueued();
        if (mode === CommandQueueMode.Concurrent) {
            this.m_concurrentChildren.push(command);
        } else {
            this.m_sequentialChildren.push(command);
        }
    }

    public tickInternal(
        deltaTime: number,
        pushActive: (command: Command) => void,
        popActive: (command: Command) => void,
    ): { done: boolean; failed: boolean; unhandledError?: unknown } {
        if (this.isTerminal) {
            return { done: true, failed: this.m_state === CommandState.Failed };
        }

        const context = new CommandContext((child, mode) => this.enqueueChild(child, mode));
        pushActive(this);
        try {
            if (this.m_state === CommandState.Created) {
                this.m_state = CommandState.Running;
                this.m_startedAt = Date.now();
                CoreLog.log(LogCategory.Command, `[Core.Command] ${this.getCommandName()} start.`);
                this.onStart(context);
            }

            if (this.m_failure === undefined && !this.m_selfCompleted) {
                this.m_selfCompleted = this.onTick(context, deltaTime) === true;
            }
        } catch (error) {
            context.invalidate();
            popActive(this);
            this.failInternal(error);
            return { done: true, failed: true, unhandledError: error };
        } finally {
            context.invalidate();
            if (this.m_state === CommandState.Running) {
                popActive(this);
            }
        }

        if (this.m_failure !== undefined) {
            this.failInternal(this.m_failure);
            return { done: true, failed: true };
        }

        // 先推进并发子队列，再推进顺序子队列。
        const childResult = this.tickChildren(deltaTime, pushActive, popActive);
        if (childResult.failed) {
            this.failInternal(childResult.error);
            return { done: true, failed: true, unhandledError: childResult.unhandledError };
        }

        if (this.m_selfCompleted && childResult.done) {
            this.succeedInternal();
            return { done: true, failed: false };
        }

        return { done: false, failed: false };
    }

    public cancelInternal(): void {
        if (this.isTerminal) {
            return;
        }
        this.cancelAllChildren();
        this.m_state = CommandState.Canceled;
        CoreLog.log(LogCategory.Command, `[Core.Command] ${this.getCommandName()} canceled.`);
        this.onCanceled();
    }

    private tickChildren(
        deltaTime: number,
        pushActive: (command: Command) => void,
        popActive: (command: Command) => void,
    ): { done: boolean; failed: boolean; error?: unknown; unhandledError?: unknown } {
        let index = 0;
        while (index < this.m_concurrentChildren.length) {
            const child = this.m_concurrentChildren[index];
            const result = child.tickInternal(deltaTime, pushActive, popActive);
            if (result.failed) {
                this.m_concurrentChildren.splice(index, 1);
                this.cancelAllChildren();
                return { done: true, failed: true, error: child.failure, unhandledError: result.unhandledError };
            }
            if (result.done) {
                this.m_concurrentChildren.splice(index, 1);
            } else {
                index++;
            }
        }

        while (this.m_sequentialChildren.length > 0) {
            const child = this.m_sequentialChildren[0];
            const result = child.tickInternal(deltaTime, pushActive, popActive);
            if (result.failed) {
                this.m_sequentialChildren.shift();
                this.cancelAllChildren();
                return { done: true, failed: true, error: child.failure, unhandledError: result.unhandledError };
            }
            if (!result.done) {
                return { done: false, failed: false };
            }
            this.m_sequentialChildren.shift();
        }

        return { done: this.m_concurrentChildren.length === 0, failed: false };
    }

    private cancelAllChildren(): void {
        const concurrent = this.m_concurrentChildren.splice(0, this.m_concurrentChildren.length);
        const sequential = this.m_sequentialChildren.splice(0, this.m_sequentialChildren.length);
        for (const child of concurrent) {
            child.cancelInternal();
        }
        for (const child of sequential) {
            child.cancelInternal();
        }
    }

    private succeedInternal(): void {
        this.m_state = CommandState.Succeeded;
        const costSeconds = this.m_startedAt > 0 ? ((Date.now() - this.m_startedAt) / 1000).toFixed(3) : "0.000";
        CoreLog.log(LogCategory.Command, `[Core.Command] ${this.getCommandName()} succeeded (${costSeconds}s).`);
        this.onSucceeded();
    }

    private failInternal(error: unknown): void {
        this.cancelAllChildren();
        this.m_failure = error;
        this.m_state = CommandState.Failed;
        CoreLog.warn(LogCategory.Command, `[Core.Command] ${this.getCommandName()} failed.`, error);
        this.onFailed(error);
    }
}
