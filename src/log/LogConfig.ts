import { isValidLogCategory, LogCategory } from "./LogCategory.js";

export interface LogConfigOptions {
    /** 覆盖默认开关的分类映射。 */
    categories?: Partial<Record<LogCategory, boolean>>;
    /** 是否启用错误与异常保护（默认 true，关闭分类时仍保留错误输出）。 */
    alwaysLogErrors?: boolean;
    /** 自定义字符串标签总开关（默认 true）。 */
    customTagEnabled?: boolean;
}

const DEFAULT_CATEGORY_FLAGS: Readonly<Record<LogCategory, boolean>> = {
    [LogCategory.Stage]: true,
    [LogCategory.Login]: true,
    [LogCategory.Sdk]: true,
    [LogCategory.UI]: true,
    [LogCategory.Platform]: true,
    [LogCategory.Audio]: true,
    [LogCategory.Net]: true,
    [LogCategory.Config]: true,
    [LogCategory.Record]: true,
    [LogCategory.Save]: true,
    [LogCategory.Resource]: false,
    [LogCategory.Pool]: false,
    [LogCategory.Load]: false,
    [LogCategory.Command]: false,
};

// 按功能分类与标签控制 CoreLog 输出的运行时配置。
export class LogConfig {
    private readonly m_enabledCategories = new Map<LogCategory, boolean>();
    private m_alwaysLogErrors: boolean;
    private m_customTagEnabled: boolean;

    // 按默认值和可选覆盖项创建日志配置。
    public constructor(options: LogConfigOptions = {}) {
        for (const key of Object.keys(DEFAULT_CATEGORY_FLAGS)) {
            const category = Number(key) as LogCategory;
            const defaultValue = DEFAULT_CATEGORY_FLAGS[category];
            const override = options.categories?.[category];
            this.m_enabledCategories.set(category, override ?? defaultValue);
        }
        this.m_alwaysLogErrors = options.alwaysLogErrors ?? true;
        this.m_customTagEnabled = options.customTagEnabled ?? true;
    }

    // 创建采用默认开关的运行时配置实例。
    public static createDefault(options?: LogConfigOptions): LogConfig {
        return new LogConfig(options);
    }

    // 查询是否开启错误保护。
    public get alwaysLogErrors(): boolean {
        return this.m_alwaysLogErrors;
    }

    // 设置错误保护开关。
    public setAlwaysLogErrors(enabled: boolean): this {
        this.m_alwaysLogErrors = enabled;
        return this;
    }

    // 查询自定义标签总开关。
    public get customTagEnabled(): boolean {
        return this.m_customTagEnabled;
    }

    // 设置自定义标签总开关。
    public setCustomTagEnabled(enabled: boolean): this {
        this.m_customTagEnabled = enabled;
        return this;
    }

    // 查询指定分类是否允许输出普通日志和警告；未定义枚举返回 false。
    public isEnabled(category: LogCategory): boolean {
        return this.m_enabledCategories.get(category) ?? false;
    }

    // 设置指定分类的开关；传入未定义分类时抛出异常。
    public setEnabled(category: LogCategory, enabled: boolean): this {
        if (!isValidLogCategory(category)) {
            throw new RangeError(`Undefined LogCategory: ${String(category)}.`);
        }
        this.m_enabledCategories.set(category, enabled);
        return this;
    }
}
