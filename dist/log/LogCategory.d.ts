/** 内置日志功能分类，与 Unity 版 LogCategory 保持一致并补充 Net 分类。 */
export declare enum LogCategory {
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
    Config = 12
}
export declare function isValidLogCategory(category: unknown): category is LogCategory;
