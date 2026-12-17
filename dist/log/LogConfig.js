import { isValidLogCategory, LogCategory } from "./LogCategory.js";
const DEFAULT_CATEGORY_FLAGS = {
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
    // 按默认值和可选覆盖项创建日志配置。
    constructor(options = {}) {
        var _a, _b, _c;
        this.m_enabledCategories = new Map();
        for (const key of Object.keys(DEFAULT_CATEGORY_FLAGS)) {
            const category = Number(key);
            const defaultValue = DEFAULT_CATEGORY_FLAGS[category];
            const override = (_a = options.categories) === null || _a === void 0 ? void 0 : _a[category];
            this.m_enabledCategories.set(category, override !== null && override !== void 0 ? override : defaultValue);
        }
        this.m_alwaysLogErrors = (_b = options.alwaysLogErrors) !== null && _b !== void 0 ? _b : true;
        this.m_customTagEnabled = (_c = options.customTagEnabled) !== null && _c !== void 0 ? _c : true;
    }
    // 创建采用默认开关的运行时配置实例。
    static createDefault(options) {
        return new LogConfig(options);
    }
    // 查询是否开启错误保护。
    get alwaysLogErrors() {
        return this.m_alwaysLogErrors;
    }
    // 设置错误保护开关。
    setAlwaysLogErrors(enabled) {
        this.m_alwaysLogErrors = enabled;
        return this;
    }
    // 查询自定义标签总开关。
    get customTagEnabled() {
        return this.m_customTagEnabled;
    }
    // 设置自定义标签总开关。
    setCustomTagEnabled(enabled) {
        this.m_customTagEnabled = enabled;
        return this;
    }
    // 查询指定分类是否允许输出普通日志和警告；未定义枚举返回 false。
    isEnabled(category) {
        var _a;
        return (_a = this.m_enabledCategories.get(category)) !== null && _a !== void 0 ? _a : false;
    }
    // 设置指定分类的开关；传入未定义分类时抛出异常。
    setEnabled(category, enabled) {
        if (!isValidLogCategory(category)) {
            throw new RangeError(`Undefined LogCategory: ${String(category)}.`);
        }
        this.m_enabledCategories.set(category, enabled);
        return this;
    }
}
