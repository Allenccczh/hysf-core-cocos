import { LogCategory } from "./LogCategory.js";
import type { LogConfig } from "./LogConfig.js";
export type LogTarget = LogCategory | string;
export declare class CoreLog {
    static configure(config: LogConfig | null): void;
    static isEnabled(category: LogCategory): boolean;
    static isErrorEnabled(category: LogCategory): boolean;
    static isTagEnabled(tag: string): boolean;
    static isTagErrorEnabled(tag: string): boolean;
    static log(target: LogTarget, ...args: unknown[]): void;
    static warn(target: LogTarget, ...args: unknown[]): void;
    static error(target: LogTarget, ...args: unknown[]): void;
    private static shouldWriteCategory;
    private static shouldWriteTag;
    private static reportMissingConfigurationOnce;
}
export declare function resetCoreLogForTests(): void;
