import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
const SIDEBAR_SCENE = "011023";
const DESKTOP_SOURCES = new Set(["retention_desk_ios", "retention_apk", "shortcut_app"]);
// 实现快手小游戏特有的原生能力。
export class PlatformKs extends PlatformBase {
    // 绑定快手运行环境的原生 API。
    constructor(onEvent) {
        super(PLATFORM_TYPE.KUAISHOU, typeof ks === "undefined" ? undefined : ks, onEvent);
    }
    // 查询快手侧边栏入口是否可用。
    checkScene(callback) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.checkSliderBarIsAvailable)) {
            callback(false);
            return;
        }
        sdk.checkSliderBarIsAvailable({
            success: ({ isExist }) => callback(isExist === true),
            fail: (error) => {
                this.logWarn("检查快手侧边栏入口失败。", error);
                callback(false);
            },
        });
    }
    // 判断快手小游戏是否从侧边栏进入。
    checkSideBar() {
        return this.enterScene === SIDEBAR_SCENE;
    }
    // 判断快手小游戏是否由桌面快捷方式拉起。
    checkDesktop() {
        var _a, _b, _c;
        return DESKTOP_SOURCES.has((_c = (_b = (_a = this.m_launchOptions) === null || _a === void 0 ? void 0 : _a.from) !== null && _b !== void 0 ? _b : this.enterScene) !== null && _c !== void 0 ? _c : "");
    }
    // 将小游戏添加到快手的常用入口。
    addCommonUse(options = {}) {
        var _a;
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.addCommonUse)) {
            const error = new Error("Native addCommonUse is unavailable on this platform.");
            this.logWarn("添加快手常用入口失败：当前平台不支持 addCommonUse。", error);
            (_a = options.fail) === null || _a === void 0 ? void 0 : _a.call(options, error);
            return;
        }
        this.logInfo("添加快手常用入口开始。");
        sdk.addCommonUse(Object.assign(Object.assign({}, options), { success: (result) => {
                var _a;
                this.logInfo("添加快手常用入口成功。", result);
                (_a = options.success) === null || _a === void 0 ? void 0 : _a.call(options, result);
            }, fail: (error) => {
                var _a;
                this.logWarn("添加快手常用入口失败。", error);
                (_a = options.fail) === null || _a === void 0 ? void 0 : _a.call(options, error);
            } }));
    }
    // 请求快手原生登录时使用强制登录模式。
    getLoginOptions() {
        return { force: true };
    }
    // 选取快手分享模板并合并调用方参数。
    getSharePayload(options = {}) {
        return this.getTemplateSharePayload(options);
    }
    // 优先读取新字段，兼容旧配置中的快手激励视频广告位。
    getRewardAdUnitId(config) {
        var _a;
        return (_a = config === null || config === void 0 ? void 0 : config.ksAdID) !== null && _a !== void 0 ? _a : config === null || config === void 0 ? void 0 : config.KsAdID;
    }
    // 优先读取新字段，兼容旧配置中的快手插屏广告位。
    getInterstitialAdUnitId(config) {
        var _a;
        return (_a = config === null || config === void 0 ? void 0 : config.ksIAdID) !== null && _a !== void 0 ? _a : config === null || config === void 0 ? void 0 : config.KsIAdID;
    }
}
