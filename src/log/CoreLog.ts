import { LogCategory } from "./LogCategory.js";
import type { LogConfig } from "./LogConfig.js";

export type LogTarget = LogCategory | string;

const MISSING_CONFIGURATION_MESSAGE =
    "[CoreLog] LogConfig is not configured; using default log settings (all categories enabled).";

let m_configuration: LogConfig | null = null;
let m_missingConfigurationReported = false;

// 校验自定义日志标签不为空或纯空白。
function validateTag(tag: string): void {
    if (tag.trim().length === 0) {
        throw new Error("Log tag must not be empty or whitespace.");
    }
}

// 为自定义标签消息拼接统一前缀。
function formatTaggedArgs(tag: string, args: unknown[]): unknown[] {
    if (args.length === 0) {
        return [`[${tag}]`];
    }
    const [first, ...rest] = args;
    if (typeof first === "string") {
        return [`[${tag}] ${first}`, ...rest];
    }
    return [`[${tag}]`, ...args];
}

// 为所有底层模块与业务代码提供按分类或标签控制的统一日志入口。
export class CoreLog {
    // 注入或清除全局日志配置；传入 null 恢复未配置状态并允许下次重新报告漏配。
    public static configure(config: LogConfig | null): void {
        m_configuration = config;
        m_missingConfigurationReported = false;
    }

    // 判断指定内置分类是否允许输出普通日志和警告。
    public static isEnabled(category: LogCategory): boolean {
        return m_configuration === null || m_configuration.isEnabled(category);
    }

    // 判断指定内置分类是否允许输出错误与异常。
    public static isErrorEnabled(category: LogCategory): boolean {
        return m_configuration === null || m_configuration.alwaysLogErrors || m_configuration.isEnabled(category);
    }

    // 判断指定自定义标签是否允许输出普通日志和警告。
    public static isTagEnabled(tag: string): boolean {
        validateTag(tag);
        return m_configuration === null || m_configuration.customTagEnabled;
    }

    // 判断指定自定义标签是否允许输出错误与异常。
    public static isTagErrorEnabled(tag: string): boolean {
        validateTag(tag);
        return m_configuration === null || m_configuration.alwaysLogErrors || m_configuration.customTagEnabled;
    }

    // 输出普通日志，支持内置 LogCategory 或自定义字符串标签。
    public static log(target: LogTarget, ...args: unknown[]): void {
        if (typeof target === "string") {
            if (!this.shouldWriteTag(target, false)) {
                return;
            }
            console.log(...formatTaggedArgs(target, args));
            return;
        }
        if (!this.shouldWriteCategory(target, false)) {
            return;
        }
        console.log(...args);
    }

    // 输出警告日志，支持内置 LogCategory 或自定义字符串标签。
    public static warn(target: LogTarget, ...args: unknown[]): void {
        if (typeof target === "string") {
            if (!this.shouldWriteTag(target, false)) {
                return;
            }
            console.warn(...formatTaggedArgs(target, args));
            return;
        }
        if (!this.shouldWriteCategory(target, false)) {
            return;
        }
        console.warn(...args);
    }

    // 输出错误日志或异常对象，受 alwaysLogErrors 保护。
    public static error(target: LogTarget, ...args: unknown[]): void {
        if (typeof target === "string") {
            if (!this.shouldWriteTag(target, true)) {
                return;
            }
            console.error(...formatTaggedArgs(target, args));
            return;
        }
        if (!this.shouldWriteCategory(target, true)) {
            return;
        }
        console.error(...args);
    }

    private static shouldWriteCategory(category: LogCategory, isError: boolean): boolean {
        this.reportMissingConfigurationOnce();
        return isError ? this.isErrorEnabled(category) : this.isEnabled(category);
    }

    private static shouldWriteTag(tag: string, isError: boolean): boolean {
        const enabled = isError ? this.isTagErrorEnabled(tag) : this.isTagEnabled(tag);
        this.reportMissingConfigurationOnce();
        return enabled;
    }

    private static reportMissingConfigurationOnce(): void {
        if (m_configuration !== null || m_missingConfigurationReported) {
            return;
        }
        m_missingConfigurationReported = true;
        console.warn(MISSING_CONFIGURATION_MESSAGE);
    }
}

// 仅供内部单元测试重置全局日志状态，不从包根导出。
export function resetCoreLogForTests(): void {
    m_configuration = null;
    m_missingConfigurationReported = false;
}
