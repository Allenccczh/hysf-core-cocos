import type { LoadCommand } from "./LoadCommand.js";
export declare class LoadProgressTracker {
    private static m_defaultInstance?;
    private readonly m_commands;
    static getInstance(): LoadProgressTracker;
    track(command: LoadCommand): this;
    trackAll(commands: readonly LoadCommand[]): this;
    get commands(): readonly LoadCommand[];
    get progress(): number;
    get statusText(): string;
    get isFinished(): boolean;
    get isSucceeded(): boolean;
    get isFailed(): boolean;
    get firstFailure(): unknown;
    reset(): void;
}
export declare function resetLoadProgressTrackerForTests(): void;
