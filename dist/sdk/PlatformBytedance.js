import { game } from "cc";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import { SdkEvent } from "./SdkEvent.js";
const FEED_SCENE_SUFFIX = "3041";
const SIDEBAR_SCENES = new Set(["021001", "021036", "101001", "101036"]);
const SIDEBAR_LAUNCH_FROM = "homepage";
const SIDEBAR_LOCATION = "sidebar_card";
const DESKTOP_SCENES = new Set(["021020", "101020"]);
// 规范化可选文本字段，缺失或非字符串时返回空字符串。
function normalizeText(value) {
    return typeof value === "string" ? value.trim() : "";
}
// 实现抖音小游戏特有的原生能力。
export class PlatformBytedance extends PlatformBase {
    // 绑定抖音运行环境的原生 API。
    constructor(onEvent) {
        super(PLATFORM_TYPE.BYTEDANCE, typeof tt === "undefined" ? undefined : tt, onEvent);
    }
    // 同时更新 Creator 和抖音的首选帧率。
    setFrameRate(frameRate) {
        game.frameRate = frameRate;
        super.setFrameRate(frameRate);
    }
    // 判断抖音小游戏是否从侧边栏场景或侧边栏卡片入口进入。
    checkSideBar() {
        var _a, _b, _c, _d, _e, _f;
        const normalizedScene = (_b = (_a = this.enterScene) === null || _a === void 0 ? void 0 : _a.trim()) !== null && _b !== void 0 ? _b : "";
        if (SIDEBAR_SCENES.has(normalizedScene)) {
            return true;
        }
        const launchFrom = normalizeText((_d = (_c = this.m_launchOptions) === null || _c === void 0 ? void 0 : _c.launchFrom) !== null && _d !== void 0 ? _d : (_e = this.m_launchOptions) === null || _e === void 0 ? void 0 : _e.launch_from);
        const location = normalizeText((_f = this.m_launchOptions) === null || _f === void 0 ? void 0 : _f.location);
        return launchFrom === SIDEBAR_LAUNCH_FROM && location === SIDEBAR_LOCATION;
    }
    // 判断抖音小游戏是否从桌面场景进入。
    checkDesktop() {
        var _a;
        return DESKTOP_SCENES.has((_a = this.enterScene) !== null && _a !== void 0 ? _a : "");
    }
    // 读取抖音信息流入口的渠道值。
    getFeedGameChannel() {
        var _a, _b, _c;
        if (!((_a = this.enterScene) === null || _a === void 0 ? void 0 : _a.endsWith(FEED_SCENE_SUFFIX))) {
            return 0;
        }
        const channel = Number((_c = (_b = this.m_launchOptions) === null || _b === void 0 ? void 0 : _b.query) === null || _c === void 0 ? void 0 : _c.feed_game_channel);
        return Number.isFinite(channel) ? channel : 0;
    }
    // 检查抖音信息流订阅，需要时请求订阅已配置的内容。
    checkFeedSubscribeStatus(callback) {
        var _a;
        const sdk = this.m_sdk;
        const contentIDs = (_a = this.getAppConfig()) === null || _a === void 0 ? void 0 : _a.contentId;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.checkFeedSubscribeStatus) || !(contentIDs === null || contentIDs === void 0 ? void 0 : contentIDs.length)) {
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        const options = { type: "play", scene: 3 };
        sdk.checkFeedSubscribeStatus(Object.assign(Object.assign({}, options), { success: ({ status }) => {
                if (status) {
                    callback === null || callback === void 0 ? void 0 : callback(true);
                }
                else if (sdk.requestFeedSubscribe) {
                    sdk.requestFeedSubscribe(Object.assign(Object.assign({}, options), { contentIDs, success: () => callback === null || callback === void 0 ? void 0 : callback(true), fail: () => callback === null || callback === void 0 ? void 0 : callback(false) }));
                }
                else {
                    callback === null || callback === void 0 ? void 0 : callback(false);
                }
            }, fail: () => callback === null || callback === void 0 ? void 0 : callback(false) }));
    }
    // 同时写入抖音原生日志管理器与控制台，受 LogCategory.Platform 开关控制。
    log(...args) {
        var _a;
        if (CoreLog.isEnabled(LogCategory.Platform)) {
            (_a = this.m_logManager) === null || _a === void 0 ? void 0 : _a.log(...args);
        }
        super.log(...args);
    }
    // 警告日志同时写入抖音原生日志管理器与控制台，保留告警级别。
    logWarn(message, ...args) {
        var _a;
        if (CoreLog.isEnabled(LogCategory.Platform)) {
            (_a = this.m_logManager) === null || _a === void 0 ? void 0 : _a.log(`${this.logPrefix} [WARN] ${message}`, ...args);
        }
        super.logWarn(message, ...args);
    }
    // 冷启动时合并 getLaunchOptionsSync 与 getAppInfoSync 的侧边栏来源字段。
    readInitialLaunchOptions() {
        var _a, _b, _c, _d;
        const launchOptions = super.readInitialLaunchOptions();
        let appInfo;
        try {
            appInfo = (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.getAppInfoSync) === null || _b === void 0 ? void 0 : _b.call(_a);
        }
        catch (error) {
            this.logWarn("读取抖音宿主应用信息失败。", error);
        }
        if (!appInfo) {
            return launchOptions;
        }
        const mergedLaunchFrom = normalizeText((_c = launchOptions === null || launchOptions === void 0 ? void 0 : launchOptions.launchFrom) !== null && _c !== void 0 ? _c : launchOptions === null || launchOptions === void 0 ? void 0 : launchOptions.launch_from)
            || normalizeText((_d = appInfo.launchFrom) !== null && _d !== void 0 ? _d : appInfo.launch_from);
        const mergedLocation = normalizeText(launchOptions === null || launchOptions === void 0 ? void 0 : launchOptions.location) || normalizeText(appInfo.location);
        if (!mergedLaunchFrom && !mergedLocation) {
            return launchOptions;
        }
        return Object.assign(Object.assign(Object.assign({}, launchOptions), (mergedLaunchFrom ? { launchFrom: mergedLaunchFrom } : {})), (mergedLocation ? { location: mergedLocation } : {}));
    }
    // 注册抖音菜单分享回调。
    registerNativeEvents() {
        var _a, _b, _c, _d;
        super.registerNativeEvents();
        this.m_logManager = (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.getLogManager) === null || _b === void 0 ? void 0 : _b.call(_a, {});
        (_d = (_c = this.m_sdk) === null || _c === void 0 ? void 0 : _c.onShareAppMessage) === null || _d === void 0 ? void 0 : _d.call(_c, () => {
            const payload = this.getSharePayload();
            this.emit(SdkEvent.SHARE_APP, payload);
            return payload;
        });
    }
    // 读取抖音订阅消息模板列表。
    getSubscriptionTemplateIds(config) {
        return config === null || config === void 0 ? void 0 : config.dytmplIds;
    }
    // 读取抖音激励视频广告位。
    getRewardAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.byteAdID;
    }
    // 读取抖音插屏广告位。
    getInterstitialAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.byteIAdID;
    }
    // 选取抖音分享模板并合并调用方参数。
    getSharePayload(options = {}) {
        return this.getTemplateSharePayload(options);
    }
}
