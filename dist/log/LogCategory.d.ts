/** 内置日志功能分类。两端保留各自已有的枚举值。 */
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
    Config = 12,
    Record = 13,
    Save = 14
}
export declare function isValidLogCategory(category: unknown): category is LogCategory;
