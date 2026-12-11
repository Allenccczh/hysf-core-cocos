import type { Command } from "./Command.js";
import { CommandQueueMode } from "./CommandState.js";
export declare class CommandContext {
    private readonly m_enqueueHandler;
    private m_active;
    constructor(m_enqueueHandler: (command: Command, mode: CommandQueueMode) => void);
    enqueue(command: Command, mode?: CommandQueueMode): void;
    invalidate(): void;
}
