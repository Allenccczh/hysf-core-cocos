import { CoreLog } from "../../log/CoreLog.js";
import { LogCategory } from "../../log/LogCategory.js";
import { Module } from "../Modules/Module.js";
import type { Command } from "./Command.js";
import { CommandQueueMode } from "./CommandState.js";

// 帧驱动命令调度器，作为 Module 由 ModuleManager 统一启停和推进。
export class CommandScheduler extends Module {
    private readonly m_sequentialQueue: Command[] = [];
    private readonly m_concurrentQueue: Command[] = [];
    private readonly m_activeStack: Command[] = [];
    private m_isStarted = false;
    private m_isTicking = false;

    protected constructor() {
        super();
    }

    // 查询调度器是否已启动并可接受命令。
    public get isStarted(): boolean {
        return this.m_isStarted;
    }

    // 查询当前是否仍有待执行的根命令。
    public get hasPendingCommands(): boolean {
        return this.m_sequentialQueue.length > 0 || this.m_concurrentQueue.length > 0;
    }

    // 启动调度器，允许接受与推进命令。
    public start(): void {
        this.m_isStarted = true;
    }

    // 停止调度器并取消全部未完成的根命令及其子命令。
    public stop(): void {
        if (!this.m_isStarted) {
            return;
        }
        this.m_isStarted = false;
        this.cancelAllRootCommands();
    }

    // 提交命令；未启动时返回 false 且不消耗该命令的入队资格。
    public addCommand(command: Command, mode: CommandQueueMode = CommandQueueMode.Sequential): boolean {
        if (!command) {
            throw new Error("Command must not be null or undefined.");
        }
        if (mode !== CommandQueueMode.Sequential && mode !== CommandQueueMode.Concurrent) {
            throw new Error(`Unsupported CommandQueueMode: ${String(mode)}.`);
        }
        if (!this.m_isStarted) {
            CoreLog.warn(LogCategory.Command, "[Core.Command] CommandScheduler is not started; command rejected.");
            return false;
        }

        // 在活跃命令的 onStart/onTick 中调用 addCommand 时，自动加入栈顶父命令的子队列。
        if (this.m_activeStack.length > 0) {
            const top = this.m_activeStack[this.m_activeStack.length - 1];
            top.enqueueChild(command, mode);
            return true;
        }

        command.markEnqueued();
        if (mode === CommandQueueMode.Concurrent) {
            this.m_concurrentQueue.push(command);
        } else {
            this.m_sequentialQueue.push(command);
        }
        return true;
    }

    // 逐帧推进所有并发根命令和当前顺序根命令。
    public tick(deltaTime: number): void {
        if (!this.m_isStarted) {
            throw new Error("CommandScheduler must be started before tick().");
        }
        if (this.m_isTicking) {
            throw new Error("Nested CommandScheduler.tick() calls are not allowed.");
        }

        this.m_isTicking = true;
        try {
            const pushActive = (cmd: Command): void => {
                this.m_activeStack.push(cmd);
            };
            const popActive = (cmd: Command): void => {
                const top = this.m_activeStack.pop();
                if (top !== cmd) {
                    CoreLog.error(LogCategory.Command, "[Core.Command] Active command stack mismatch.");
                }
            };

            let index = 0;
            while (index < this.m_concurrentQueue.length) {
                const command = this.m_concurrentQueue[index];
                const result = command.tickInternal(deltaTime, pushActive, popActive);
                if (result.failed) {
                    this.m_concurrentQueue.splice(index, 1);
                    this.cancelAllRootCommands();
                    if (result.unhandledError !== undefined) {
                        throw result.unhandledError;
                    }
                    return;
                }
                if (result.done) {
                    this.m_concurrentQueue.splice(index, 1);
                } else {
                    index++;
                }
            }

            while (this.m_sequentialQueue.length > 0) {
                const command = this.m_sequentialQueue[0];
                const result = command.tickInternal(deltaTime, pushActive, popActive);
                if (result.failed) {
                    this.m_sequentialQueue.shift();
                    this.cancelAllRootCommands();
                    if (result.unhandledError !== undefined) {
                        throw result.unhandledError;
                    }
                    return;
                }
                if (!result.done) {
                    break;
                }
                this.m_sequentialQueue.shift();
            }
        } finally {
            this.m_activeStack.length = 0;
            this.m_isTicking = false;
        }
    }

    private cancelAllRootCommands(): void {
        const concurrent = this.m_concurrentQueue.splice(0, this.m_concurrentQueue.length);
        const sequential = this.m_sequentialQueue.splice(0, this.m_sequentialQueue.length);
        for (const command of concurrent) {
            command.cancelInternal();
        }
        for (const command of sequential) {
            command.cancelInternal();
        }
    }
}

// 仅供内部单元测试重置命令调度器单例，不从包根导出。
export function resetCommandSchedulerForTests(): void {
    const existing = CommandScheduler.getExistingInstance();
    if (existing?.isStarted) {
        existing.stop();
    }
    CommandScheduler.clearInstance();
}
