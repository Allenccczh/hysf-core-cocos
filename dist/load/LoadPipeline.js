import { Command } from "../common/Commands/Command.js";
import { CommandScheduler } from "../common/Commands/CommandScheduler.js";
import { CommandQueueMode } from "../common/Commands/CommandState.js";
import { LoadProgressTracker } from "./LoadProgressTracker.js";
// 将同一拓扑阶段内的多个加载命令作为并发子命令统一推进的阶段屏障。
class LoadStageCommand extends Command {
    constructor(m_stageIndex, m_commands) {
        super();
        this.m_stageIndex = m_stageIndex;
        this.m_commands = m_commands;
    }
    getCommandName() {
        return `LoadStage${this.m_stageIndex}`;
    }
    onStart(context) {
        for (const command of this.m_commands) {
            context.enqueue(command, CommandQueueMode.Concurrent);
        }
    }
    onTick(_context, _deltaTime) {
        return true;
    }
    onCanceled() {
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
    static buildStages(steps) {
        var _a, _b;
        const stepMap = new Map();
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
            for (const depId of (_a = step.dependsOn) !== null && _a !== void 0 ? _a : []) {
                if (!stepMap.has(depId)) {
                    throw new Error(`LoadPipeline step "${step.id}" depends on unknown step "${depId}".`);
                }
            }
        }
        const remaining = new Map(stepMap);
        const completedIds = new Set();
        const stages = [];
        while (remaining.size > 0) {
            const ready = [];
            for (const step of remaining.values()) {
                const deps = (_b = step.dependsOn) !== null && _b !== void 0 ? _b : [];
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
    static enqueue(steps, options = {}) {
        var _a, _b;
        const stages = this.buildStages(steps);
        const scheduler = (_a = options.scheduler) !== null && _a !== void 0 ? _a : CommandScheduler.getInstance();
        const tracker = (_b = options.tracker) !== null && _b !== void 0 ? _b : new LoadProgressTracker();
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
