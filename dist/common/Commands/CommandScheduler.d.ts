import { Module } from "../Modules/Module.js";
import type { Command } from "./Command.js";
import { CommandQueueMode } from "./CommandState.js";
export declare class CommandScheduler extends Module {
    private readonly m_sequentialQueue;
    private readonly m_concurrentQueue;
    private readonly m_activeStack;
    private m_isStarted;
    private m_isTicking;
    protected constructor();
    get isStarted(): boolean;
    get hasPendingCommands(): boolean;
    start(): void;
    stop(): void;
    addCommand(command: Command, mode?: CommandQueueMode): boolean;
    tick(deltaTime: number): void;
    private cancelAllRootCommands;
}
export declare function resetCommandSchedulerForTests(): void;
