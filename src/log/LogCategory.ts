/** 内置日志功能分类，与 Unity 版 LogCategory 保持一致并补充 Net 分类。 */
export enum LogCategory {
    Stage = 0,
    Login = 1,
    Sdk = 2,
    UI = 3,
    Platform = 4,
    Resource = 5,
    Pool = 6,
    Load = 7,
    Command = 8,
    Audio = 10,
    Net = 11,
    Config = 12,
}

const VALID_CATEGORIES = new Set<number>([
    LogCategory.Stage,
    LogCategory.Login,
    LogCategory.Sdk,
    LogCategory.UI,
    LogCategory.Platform,
    LogCategory.Resource,
    LogCategory.Pool,
    LogCategory.Load,
    LogCategory.Command,
    LogCategory.Audio,
    LogCategory.Net,
    LogCategory.Config,
]);

// 检查值是否为已定义的内置日志分类枚举。
export function isValidLogCategory(category: unknown): category is LogCategory {
    return typeof category === "number" && VALID_CATEGORIES.has(category);
}
