import { Command } from "../common/Commands/Command.js";
import type { CommandContext } from "../common/Commands/CommandContext.js";
import { CommandScheduler } from "../common/Commands/CommandScheduler.js";
import { CommandQueueMode } from "../common/Commands/CommandState.js";
import type { LoadCommand } from "./LoadCommand.js";
import { LoadProgressTracker } from "./LoadProgressTracker.js";

export interface LoadPipelineStep {
    /** 步骤唯一标识，供其他步骤在 dependsOn 中引用。 */
    readonly id: string;
    /** 本步骤对应的加载命令。 */
    readonly command: LoadCommand;
    /** 前置依赖的步骤 ID 列表；所有依赖完成后本步骤才会启动。 */
    readonly dependsOn?: readonly string[];
}

// 将同一拓扑阶段内的多个加载命令作为并发子命令统一推进的阶段屏障。
class LoadStageCommand extends Command {
    public constructor(
        private readonly m_stageIndex: number,
        private readonly m_commands: readonly LoadCommand[],
    ) {
        super();
    }

    protected override getCommandName(): string {
        return `LoadStage${this.m_stageIndex}`;
    }

    protected override onStart(context: CommandContext): void {
        for (const command of this.m_commands) {
            context.enqueue(command, CommandQueueMode.Concurrent);
        }
    }

    protected override onTick(_context: CommandContext, _deltaTime: number): boolean {
        return true;
    }

    protected override onCanceled(): void {
        // 若本阶段尚未启动即被取消，需要同步取消尚未入队的阶段内加载步骤，确保进度跟踪器进入终态。
        for (const command of this.m_commands) {
            if (!command.isTerminal) {
                command.cancelInternal();
            }
        }
    }
}

// 纯配置驱动的 DAG 拓扑加载编排器，将存在 dependsOn 关系的加载步骤拆分为串行阶段与阶段内并发命令。
export class LoadPipeline {
    // 按 dependsOn 依赖关系进行拓扑分层，返回按顺序执行的阶段列表；缺失依赖或环形依赖时抛错。
    public static buildStages(steps: readonly LoadPipelineStep[]): LoadCommand[][] {
        const stepMap = new Map<string, LoadPipelineStep>();
        for (const step of steps) {
            if (!step.id || step.id.trim().length === 0) {
                throw new Error("LoadPipeline step id must not be empty or whitespace.");
            }
            if (stepMap.has(step.id)) {
                throw new Error(`Duplicate LoadPipeline step id: "${step.id}".`);
            }
            stepMap.set(step.id, step);
        }

        for (const step of steps) {
            for (const depId of step.dependsOn ?? []) {
                if (!stepMap.has(depId)) {
                    throw new Error(`LoadPipeline step "${step.id}" depends on unknown step "${depId}".`);
                }
            }
        }

        const remaining = new Map<string, LoadPipelineStep>(stepMap);
        const completedIds = new Set<string>();
        const stages: LoadCommand[][] = [];

        while (remaining.size > 0) {
            const ready: LoadPipelineStep[] = [];
            for (const step of remaining.values()) {
                const deps = step.dependsOn ?? [];
                if (deps.every((depId) => completedIds.has(depId))) {
                    ready.push(step);
                }
            }
            if (ready.length === 0) {
                const cycleIds = Array.from(remaining.keys()).join(", ");
                throw new Error(`Circular dependency detected in LoadPipeline: ${cycleIds}.`);
            }

            stages.push(ready.map((step) => step.command));
            for (const step of ready) {
                remaining.delete(step.id);
                completedIds.add(step.id);
            }
        }

        return stages;
    }

    // 拓扑分层后将全部步骤登记到 tracker，并按阶段顺序提交到 CommandScheduler。
    public static enqueue(
        steps: readonly LoadPipelineStep[],
        options: { scheduler?: CommandScheduler; tracker?: LoadProgressTracker } = {},
    ): { tracker: LoadProgressTracker; stageCommands: readonly Command[]; accepted: boolean } {
        const stages = this.buildStages(steps);
        const scheduler = options.scheduler ?? CommandScheduler.getInstance();
        const tracker = options.tracker ?? new LoadProgressTracker();

        const stageCommands = stages.map((commands, index) => new LoadStageCommand(index + 1, commands));
        if (!scheduler.isStarted) {
            return { tracker, stageCommands, accepted: false };
        }

        for (const step of steps) {
            tracker.track(step.command);
        }

        for (const stageCommand of stageCommands) {
            if (!scheduler.addCommand(stageCommand, CommandQueueMode.Sequential)) {
                return { tracker, stageCommands, accepted: false };
            }
        }
        return { tracker, stageCommands, accepted: true };
    }
}
