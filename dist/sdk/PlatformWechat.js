import { game } from "cc";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import { SdkEvent } from "./SdkEvent.js";
const DESKTOP_SCENE = "1023";
const SHARE_SUCCESS_INTERVAL_MS = 4000;
const SHARE_PENDING_TIMEOUT_MS = 60000;
// 实现微信小游戏特有的原生能力。
export class PlatformWechat extends PlatformBase {
    // 绑定微信运行环境的原生 API。
    constructor(onEvent) {
        super(PLATFORM_TYPE.WECHAT, typeof wx === "undefined" ? undefined : wx, onEvent);
    }
    // 同时更新 Creator 和微信的首选帧率。
    setFrameRate(frameRate) {
        game.frameRate = frameRate;
        super.setFrameRate(frameRate);
    }
    // 微信插屏当前已禁用，直接记录诊断并返回 false。
    showInterstitialAd(callback) {
        if (!PlatformWechat.m_interstitialAdEnabled) {
            this.logInfo("插屏广告请求开始。");
            this.logWarn("插屏广告请求失败：微信插屏广告当前已禁用。");
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        super.showInterstitialAd(callback);
    }
    // 按原生分享返回前台的时长估算分享结果。
    shareApp(callback, options = {}) {
        var _a, _b;
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.shareAppMessage)) {
            this.logWarn("分享请求失败：当前环境不支持微信原生分享。");
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        if (this.m_pendingShare) {
            this.logWarn("分享请求被拒绝：已有待结算的微信分享。");
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        const payload = this.getSharePayload(options);
        if (callback) {
            const timeout = setTimeout(() => {
                this.logWarn("微信分享等待切回前台超时，自动结束待处理状态。");
                this.finishShare(false);
            }, this.getSharePendingTimeoutMs());
            (_b = (_a = timeout).unref) === null || _b === void 0 ? void 0 : _b.call(_a);
            this.m_pendingShare = { startedAt: Date.now(), callback, timeout };
        }
        try {
            sdk.shareAppMessage(payload);
        }
        catch (error) {
            this.logWarn("调用微信原生分享失败。", error);
            this.finishShare(false);
            return;
        }
        this.emit(SdkEvent.SHARE_APP, payload);
    }
    // 判断微信小游戏是否从桌面入口启动。
    checkDesktop() {
        return this.enterScene === DESKTOP_SCENE;
    }
    // 查询微信小游戏是否已被用户添加。
    checkIsAddedToMyMiniProgram(callback) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.checkIsAddedToMyMiniProgram)) {
            callback(false);
            return;
        }
        sdk.checkIsAddedToMyMiniProgram({ success: ({ added }) => callback(added === true), fail: () => callback(false) });
    }
    // 使用调用方的原生布局参数创建微信用户资料授权按钮。
    createUserInfoButton(options) {
        var _a, _b;
        const button = (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.createUserInfoButton) === null || _b === void 0 ? void 0 : _b.call(_a, options);
        button === null || button === void 0 ? void 0 : button.onTap(({ userInfo }) => {
            if (userInfo) {
                this.emit(SdkEvent.AUTHORIZE_FINISH, userInfo);
            }
        });
        return button;
    }
    // 将微信原生音频中断回调交给接入项目处理。
    registerAudioInterruption(onBegin, onEnd) {
        var _a, _b, _c, _d;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.onAudioInterruptionBegin) === null || _b === void 0 ? void 0 : _b.call(_a, onBegin);
        (_d = (_c = this.m_sdk) === null || _c === void 0 ? void 0 : _c.onAudioInterruptionEnd) === null || _d === void 0 ? void 0 : _d.call(_c, onEnd);
    }
    // 读取微信安全区并注册分享和收藏通知。
    registerNativeEvents() {
        var _a, _b, _c, _d, _e, _f;
        super.registerNativeEvents();
        const sdk = this.m_sdk;
        const safeArea = (_b = (_a = sdk === null || sdk === void 0 ? void 0 : sdk.getWindowInfo) === null || _a === void 0 ? void 0 : _a.call(sdk)) === null || _b === void 0 ? void 0 : _b.safeArea;
        if (safeArea) {
            this.m_safeArea = { top: safeArea.top, bottom: safeArea.bottom };
        }
        (_c = sdk === null || sdk === void 0 ? void 0 : sdk.showShareMenu) === null || _c === void 0 ? void 0 : _c.call(sdk, { menus: ["shareAppMessage", "shareTimeline"] });
        (_d = sdk === null || sdk === void 0 ? void 0 : sdk.onShareAppMessage) === null || _d === void 0 ? void 0 : _d.call(sdk, () => {
            const payload = this.getSharePayload();
            this.emit(SdkEvent.SHARE_APP, payload);
            return payload;
        });
        (_e = sdk === null || sdk === void 0 ? void 0 : sdk.onShareTimeline) === null || _e === void 0 ? void 0 : _e.call(sdk, () => {
            this.emit(SdkEvent.SHARE_TIMELINE);
            return {};
        });
        (_f = sdk === null || sdk === void 0 ? void 0 : sdk.onAddToFavorites) === null || _f === void 0 ? void 0 : _f.call(sdk, () => {
            this.emit(SdkEvent.ADD_TO_FAVORITES);
            return {};
        });
    }
    // 回到前台时结算微信分享回调。
    onShow() {
        const pendingShare = this.m_pendingShare;
        if (pendingShare) {
            this.finishShare(Date.now() - pendingShare.startedAt >= SHARE_SUCCESS_INTERVAL_MS);
        }
    }
    // 从同一下标取得配对的微信分享图片参数。
    getSharePayload(options = {}) {
        var _a, _b;
        const config = this.getAppConfig();
        const ids = (_a = config === null || config === void 0 ? void 0 : config.shareIds) !== null && _a !== void 0 ? _a : [];
        const urls = (_b = config === null || config === void 0 ? void 0 : config.shareUrl) !== null && _b !== void 0 ? _b : [];
        const count = Math.min(ids.length, urls.length);
        if (count === 0) {
            return options;
        }
        const index = Math.floor(Math.random() * count);
        return Object.assign({ imageUrlId: ids[index], imageUrl: urls[index] }, options);
    }
    // 读取微信激励视频广告位。
    getRewardAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.wechatAdID;
    }
    // 微信插屏广告当前已禁用，启动阶段不预初始化插屏实例。
    supportsInterstitialAd() {
        return PlatformWechat.m_interstitialAdEnabled && super.supportsInterstitialAd();
    }
    // 读取微信插屏广告位。
    getInterstitialAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.wechatIAdID;
    }
    // 读取微信订阅消息模板列表。
    getSubscriptionTemplateIds(config) {
        return config === null || config === void 0 ? void 0 : config.tmplIds;
    }
    // 返回微信分享等待切回前台的超时保护时长（毫秒）。
    getSharePendingTimeoutMs() {
        return SHARE_PENDING_TIMEOUT_MS;
    }
    // 清除待处理分享并回调一次结果。
    finishShare(success) {
        const pending = this.m_pendingShare;
        this.m_pendingShare = undefined;
        if ((pending === null || pending === void 0 ? void 0 : pending.timeout) !== undefined) {
            clearTimeout(pending.timeout);
        }
        pending === null || pending === void 0 ? void 0 : pending.callback(success);
    }
}
PlatformWechat.m_interstitialAdEnabled = false;
