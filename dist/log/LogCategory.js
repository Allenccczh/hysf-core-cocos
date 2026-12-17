/** 内置日志功能分类。两端保留各自已有的枚举值。 */
export var LogCategory;
(function (LogCategory) {
    LogCategory[LogCategory["Stage"] = 0] = "Stage";
    LogCategory[LogCategory["Login"] = 1] = "Login";
    LogCategory[LogCategory["Sdk"] = 2] = "Sdk";
    LogCategory[LogCategory["UI"] = 3] = "UI";
    LogCategory[LogCategory["Platform"] = 4] = "Platform";
    LogCategory[LogCategory["Resource"] = 5] = "Resource";
    LogCategory[LogCategory["Pool"] = 6] = "Pool";
    LogCategory[LogCategory["Load"] = 7] = "Load";
    LogCategory[LogCategory["Command"] = 8] = "Command";
    LogCategory[LogCategory["Audio"] = 10] = "Audio";
    LogCategory[LogCategory["Net"] = 11] = "Net";
    LogCategory[LogCategory["Config"] = 12] = "Config";
    LogCategory[LogCategory["Record"] = 13] = "Record";
    LogCategory[LogCategory["Save"] = 14] = "Save";
})(LogCategory || (LogCategory = {}));
const VALID_CATEGORIES = new Set([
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
    LogCategory.Record,
    LogCategory.Save,
]);
// 检查值是否为已定义的内置日志分类枚举。
export function isValidLogCategory(category) {
    return typeof category === "number" && VALID_CATEGORIES.has(category);
}
