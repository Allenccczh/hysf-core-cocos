import { CommandState } from "../common/Commands/CommandState.js";
import type { LoadCommand } from "./LoadCommand.js";

// 统计一批 LoadCommand 的加权归一化进度（0..1）与汇总状态，支持多实例独立使用。
export class LoadProgressTracker {
    private static m_defaultInstance?: LoadProgressTracker;
    private readonly m_commands: LoadCommand[] = [];

    // 返回默认全局实例；需要隔离多个批次时可直接 new LoadProgressTracker()。
    public static getInstance(): LoadProgressTracker {
        return this.m_defaultInstance ??= new LoadProgressTracker();
    }

    // 登记一个要统计进度的 LoadCommand（重复登记同一实例会被忽略）。
    public track(command: LoadCommand): this {
        if (!this.m_commands.includes(command)) {
            this.m_commands.push(command);
        }
        return this;
    }

    // 批量登记多个 LoadCommand。
    public trackAll(commands: readonly LoadCommand[]): this {
        for (const command of commands) {
            this.track(command);
        }
        return this;
    }

    // 返回当前批次已登记命令的只读快照。
    public get commands(): readonly LoadCommand[] {
        return [...this.m_commands];
    }

    // 返回加权归一化进度（0..1）；未登记步骤时返回 0。
    public get progress(): number {
        if (this.m_commands.length === 0) {
            return 0;
        }
        let totalWeight = 0;
        let weightedSum = 0;
        for (const command of this.m_commands) {
            totalWeight += command.weight;
            weightedSum += command.weightedProgress;
        }
        if (totalWeight <= 0) {
            return 0;
        }
        return Math.max(0, Math.min(1, weightedSum / totalWeight));
    }

    // 返回当前正在执行的第一个步骤的状态文本；若已失败则返回失败信息。
    public get statusText(): string {
        for (const command of this.m_commands) {
            if (command.state === CommandState.Failed) {
                return command.failure instanceof Error ? command.failure.message : command.statusText;
            }
        }
        for (const command of this.m_commands) {
            if (!command.isTerminal && command.statusText) {
                return command.statusText;
            }
        }
        return "";
    }

    // 批次中所有命令均进入终态（成功、失败或取消）时返回 true。
    public get isFinished(): boolean {
        return this.m_commands.length > 0 && this.m_commands.every((cmd) => cmd.isTerminal);
    }

    // 批次中所有命令均成功时返回 true。
    public get isSucceeded(): boolean {
        return this.m_commands.length > 0 && this.m_commands.every((cmd) => cmd.state === CommandState.Succeeded);
    }

    // 批次中存在任意失败命令时返回 true。
    public get isFailed(): boolean {
        return this.m_commands.some((cmd) => cmd.state === CommandState.Failed);
    }

    // 返回第一个失败命令的失败原因；无失败时返回 undefined。
    public get firstFailure(): unknown {
        return this.m_commands.find((cmd) => cmd.state === CommandState.Failed)?.failure;
    }

    // 清空当前批次登记记录；不取消或停止任何运行中的命令。
    public reset(): void {
        this.m_commands.length = 0;
    }
}

// 仅供内部单元测试重置默认全局进度记录器，不从包根导出。
export function resetLoadProgressTrackerForTests(): void {
    LoadProgressTracker.getInstance().reset();
}
