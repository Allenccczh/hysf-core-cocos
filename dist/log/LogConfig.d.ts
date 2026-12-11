import { LogCategory } from "./LogCategory.js";
export interface LogConfigOptions {
    /** 覆盖默认开关的分类映射。 */
    categories?: Partial<Record<LogCategory, boolean>>;
    /** 是否启用错误与异常保护（默认 true，关闭分类时仍保留错误输出）。 */
    alwaysLogErrors?: boolean;
    /** 自定义字符串标签总开关（默认 true）。 */
    customTagEnabled?: boolean;
}
export declare class LogConfig {
    private readonly m_enabledCategories;
    private m_alwaysLogErrors;
    private m_customTagEnabled;
    constructor(options?: LogConfigOptions);
    static createDefault(options?: LogConfigOptions): LogConfig;
    get alwaysLogErrors(): boolean;
    setAlwaysLogErrors(enabled: boolean): this;
    get customTagEnabled(): boolean;
    setCustomTagEnabled(enabled: boolean): this;
    isEnabled(category: LogCategory): boolean;
    setEnabled(category: LogCategory, enabled: boolean): this;
}
