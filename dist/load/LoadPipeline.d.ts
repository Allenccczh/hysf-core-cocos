import { Command } from "../common/Commands/Command.js";
import { CommandScheduler } from "../common/Commands/CommandScheduler.js";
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
export declare class LoadPipeline {
    static buildStages(steps: readonly LoadPipelineStep[]): LoadCommand[][];
    static enqueue(steps: readonly LoadPipelineStep[], options?: {
        scheduler?: CommandScheduler;
        tracker?: LoadProgressTracker;
    }): {
        tracker: LoadProgressTracker;
        stageCommands: readonly Command[];
        accepted: boolean;
    };
}
