var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppConfig } from "../AppConfig.js";
import { SdkEvent } from "./SdkEvent.js";
// 实现小游戏渠道共有的原生能力和事件转发。
export class PlatformBase {
    // 保存渠道标识、原生 API 与接入方的事件入口。
    constructor(platformType, sdk, onEvent) {
        this.platformType = platformType;
        this.m_safeArea = { top: 0, bottom: 0 };
        this.m_nativeInitialized = false;
        this.m_sdk = sdk;
        this.m_onEvent = onEvent;
    }
    // 读取启动场景并注册一次渠道的显示回调。
    initNative() {
        var _a, _b;
        if (this.m_nativeInitialized) {
            return;
        }
        this.m_nativeInitialized = true;
        this.updateLaunchOptions((_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.getLaunchOptionsSync) === null || _b === void 0 ? void 0 : _b.call(_a));
        this.registerNativeEvents();
    }
    // 返回当前渠道的安全区域坐标。
    get safeArea() {
        return this.m_safeArea;
    }
    // 向原生 SDK 获取登录码。
    login() {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.login)) {
            return Promise.reject(new Error("Native login is unavailable on this platform."));
        }
        return new Promise((resolve, reject) => {
            var _a;
            (_a = sdk.login) === null || _a === void 0 ? void 0 : _a.call(sdk, Object.assign(Object.assign({}, this.getLoginOptions()), { success: ({ code }) => code ? resolve(code) : reject(new Error("Native login did not return a code.")), fail: reject }));
        });
    }
    // 判断平台是否支持原生登录。
    autoLogin() {
        var _a;
        return typeof ((_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.login) === "function";
    }
    // 设置支持的原生首选帧率。
    setFrameRate(frameRate) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.setPreferredFramesPerSecond) === null || _b === void 0 ? void 0 : _b.call(_a, frameRate);
    }
    // 查询原生侧边栏入口是否可用。
    checkScene(callback) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.checkScene)) {
            callback(false);
            return;
        }
        sdk.checkScene({ scene: "sidebar", success: ({ isExist }) => callback(isExist === true), fail: () => callback(false) });
    }
    // 跳转到原生侧边栏场景。
    navigateToScene(options = {}) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.navigateToScene) === null || _b === void 0 ? void 0 : _b.call(_a, Object.assign({ scene: "sidebar" }, options));
    }
    // 播放配置的激励广告，并在关闭或失败后回调一次结果。
    showRewardAd(callback) {
        var _a, _b, _c;
        if (this.m_rewardRequest) {
            callback(false);
            return;
        }
        const sdk = this.m_sdk;
        const adUnitId = this.getRewardAdUnitId(this.getAppConfig());
        if (!adUnitId || !(sdk === null || sdk === void 0 ? void 0 : sdk.createRewardedVideoAd)) {
            callback(false);
            return;
        }
        let ad;
        try {
            if (((_a = this.m_rewardAd) === null || _a === void 0 ? void 0 : _a.id) !== adUnitId) {
                const nativeAd = sdk.createRewardedVideoAd({ adUnitId });
                if (nativeAd) {
                    nativeAd.onClose((result) => {
                        const request = this.m_rewardRequest;
                        if ((request === null || request === void 0 ? void 0 : request.ad) === nativeAd) {
                            this.finishRewardAd(request, result === undefined || result.isEnded === true);
                        }
                    });
                    (_b = nativeAd.onError) === null || _b === void 0 ? void 0 : _b.call(nativeAd, () => {
                        const request = this.m_rewardRequest;
                        if ((request === null || request === void 0 ? void 0 : request.ad) === nativeAd && request.displayed) {
                            this.finishRewardAd(request, false);
                        }
                    });
                    this.m_rewardAd = { id: adUnitId, ad: nativeAd };
                }
                else {
                    this.m_rewardAd = undefined;
                }
            }
            ad = (_c = this.m_rewardAd) === null || _c === void 0 ? void 0 : _c.ad;
        }
        catch (_d) {
            callback(false);
            return;
        }
        if (!ad) {
            callback(false);
            return;
        }
        const request = { ad, callback, displayed: false };
        this.m_rewardRequest = request;
        void this.showAd(ad).then(() => { request.displayed = true; }, () => this.finishRewardAd(request, false));
    }
    // 展示当前配置的原生插屏广告。
    showInterstitialAd(callback) {
        var _a, _b;
        const sdk = this.m_sdk;
        const adUnitId = this.getInterstitialAdUnitId(this.getAppConfig());
        if (!adUnitId || !(sdk === null || sdk === void 0 ? void 0 : sdk.createInterstitialAd)) {
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        try {
            if (((_a = this.m_interstitialAd) === null || _a === void 0 ? void 0 : _a.id) !== adUnitId) {
                const ad = sdk.createInterstitialAd({ adUnitId });
                this.m_interstitialAd = ad ? { id: adUnitId, ad } : undefined;
            }
            const ad = (_b = this.m_interstitialAd) === null || _b === void 0 ? void 0 : _b.ad;
            if (!ad) {
                callback === null || callback === void 0 ? void 0 : callback(false);
                return;
            }
            void this.showAd(ad).then(() => callback === null || callback === void 0 ? void 0 : callback(true), () => callback === null || callback === void 0 ? void 0 : callback(false));
        }
        catch (_c) {
            callback === null || callback === void 0 ? void 0 : callback(false);
        }
    }
    // 打开原生分享，调用方可补充分享参数。
    shareApp(callback, options = {}) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.shareAppMessage)) {
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        const payload = this.getSharePayload(options);
        sdk.shareAppMessage(Object.assign(Object.assign({}, payload), { success: (result) => {
                this.emit(SdkEvent.SHARE_APP, result);
                callback === null || callback === void 0 ? void 0 : callback(true);
            }, fail: () => callback === null || callback === void 0 ? void 0 : callback(false) }));
    }
    // 请求原生权限，结果交给调用方回调处理。
    authorize(options) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.authorize) === null || _b === void 0 ? void 0 : _b.call(_a, options);
    }
    // 查询原生授权状态，0 表示已授权，1 表示未设置，2 表示拒绝。
    checkAuthorize(scope, callback) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.getSetting)) {
            callback(1);
            return;
        }
        sdk.getSetting({
            success: ({ authSetting }) => {
                const setting = authSetting === null || authSetting === void 0 ? void 0 : authSetting[scope];
                callback(setting === true ? 0 : setting === false ? 2 : 1);
            },
            fail: () => callback(1),
        });
    }
    // 打开原生授权设置页面。
    openSetting(options = {}) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.openSetting) === null || _b === void 0 ? void 0 : _b.call(_a, options);
    }
    // 获取原生用户资料并转发授权完成通知。
    getUserInfo(onSuccess, onFail) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.getUserInfo)) {
            onFail === null || onFail === void 0 ? void 0 : onFail(new Error("Native user info is unavailable on this platform."));
            return;
        }
        sdk.getUserInfo({
            success: ({ userInfo }) => {
                if (userInfo) {
                    this.emit(SdkEvent.AUTHORIZE_FINISH, userInfo);
                    onSuccess === null || onSuccess === void 0 ? void 0 : onSuccess(userInfo);
                }
                else {
                    onFail === null || onFail === void 0 ? void 0 : onFail(new Error("Native SDK did not return user info."));
                }
            },
            fail: onFail,
        });
    }
    // 请求配置中的原生订阅消息模板。
    requestSubscribeMessage(options) {
        var _a, _b, _c;
        const tmplIds = (_a = options === null || options === void 0 ? void 0 : options.tmplIds) !== null && _a !== void 0 ? _a : this.getSubscriptionTemplateIds(this.getAppConfig());
        if (tmplIds === null || tmplIds === void 0 ? void 0 : tmplIds.length) {
            (_c = (_b = this.m_sdk) === null || _b === void 0 ? void 0 : _b.requestSubscribeMessage) === null || _c === void 0 ? void 0 : _c.call(_b, Object.assign(Object.assign({}, options), { tmplIds }));
        }
    }
    // 查询原生订阅是否需要引导，无法获取状态时返回 false。
    checkSubscribe(callback) {
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.requestSubscribeMessage) || !sdk.getSetting) {
            callback(false);
            return;
        }
        sdk.getSetting({
            withSubscriptions: true,
            success: ({ subscriptionsSetting }) => callback(subscriptionsSetting == null),
            fail: () => callback(false),
        });
    }
    // 写入渠道支持的用户云存储。
    setUserCloudStorage(key, value) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.setUserCloudStorage) === null || _b === void 0 ? void 0 : _b.call(_a, { KVDataList: [{ key, value }] });
    }
    // 查询原生快捷方式状态。
    checkshortcut(options = {}) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.checkShortcut) === null || _b === void 0 ? void 0 : _b.call(_a, options);
    }
    // 添加原生快捷方式并转发成功通知。
    addshortcut(options = {}) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.addShortcut) === null || _b === void 0 ? void 0 : _b.call(_a, Object.assign(Object.assign({}, options), { success: (result) => {
                var _a;
                this.emit(SdkEvent.ADD_DESKTOP, result);
                (_a = options.success) === null || _a === void 0 ? void 0 : _a.call(options, result);
            } }));
    }
    // 判断当前启动入口是否为侧边栏。
    checkSideBar() {
        return false;
    }
    // 判断当前启动入口是否为桌面快捷方式。
    checkDesktop() {
        return false;
    }
    // 读取启动参数中的邀请人标识。
    getInviterSync() {
        var _a, _b, _c;
        return (_c = (_b = (_a = this.m_launchOptions) === null || _a === void 0 ? void 0 : _a.query) === null || _b === void 0 ? void 0 : _b.inviter) !== null && _c !== void 0 ? _c : 0;
    }
    // 发起一次原生短振动。
    vibrateShort() {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.vibrateShort) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    // 将本地图片或原生下载后的网络图片保存到相册。
    savePictureToAlbum(path, options = {}) {
        var _a, _b;
        const sdk = this.m_sdk;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.saveImageToPhotosAlbum)) {
            (_a = options.fail) === null || _a === void 0 ? void 0 : _a.call(options, new Error("Native photo album is unavailable on this platform."));
            return;
        }
        if (!/^https?:\/\//i.test(path)) {
            sdk.saveImageToPhotosAlbum(Object.assign(Object.assign({}, options), { filePath: path }));
            return;
        }
        if (!sdk.downloadFile) {
            (_b = options.fail) === null || _b === void 0 ? void 0 : _b.call(options, new Error("Native file download is unavailable on this platform."));
            return;
        }
        sdk.downloadFile({
            url: path,
            success: ({ tempFilePath, statusCode }) => {
                var _a, _b;
                if (tempFilePath && (statusCode === undefined || (statusCode >= 200 && statusCode < 300))) {
                    (_a = sdk.saveImageToPhotosAlbum) === null || _a === void 0 ? void 0 : _a.call(sdk, Object.assign(Object.assign({}, options), { filePath: tempFilePath }));
                }
                else {
                    (_b = options.fail) === null || _b === void 0 ? void 0 : _b.call(options, new Error("Native image download failed."));
                }
            },
            fail: options.fail,
        });
    }
    // 获取原生版本更新管理器，供接入项目控制更新时机。
    getUpdateManager() {
        var _a, _b;
        return (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.getUpdateManager) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    // 调用渠道的原生重启接口。
    restartMiniProgramSync() {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.restartMiniProgramSync) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    // 兼容参考项目中已有的重启调用名称。
    RestartMiniProgramSync() {
        this.restartMiniProgramSync();
    }
    // 向原生渠道报告调用方指定的场景与耗时。
    reportScene(sceneID, cost) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.reportScene) === null || _b === void 0 ? void 0 : _b.call(_a, { sceneId: sceneID, costTime: cost });
    }
    // 将平台调试信息输出到控制台。
    log(...args) {
        console.log(...args);
    }
    // 注册通用前台回调和渠道所需的原生通知。
    registerNativeEvents() {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.onShow) === null || _b === void 0 ? void 0 : _b.call(_a, (options) => {
            this.updateLaunchOptions(options);
            this.onShow();
            this.emit(SdkEvent.CHECK_SCENE, options);
        });
    }
    // 供需要处理回前台结果的渠道覆盖。
    onShow() { }
    // 保存原生启动参数和当前入口场景。
    updateLaunchOptions(options) {
        this.m_launchOptions = options;
        this.enterScene = (options === null || options === void 0 ? void 0 : options.scene) === undefined ? undefined : String(options.scene);
    }
    // 向接入项目转发一条渠道 SDK 通知。
    emit(event, payload) {
        var _a;
        (_a = this.m_onEvent) === null || _a === void 0 ? void 0 : _a.call(this, event, payload);
    }
    // 返回原生登录需要的渠道选项。
    getLoginOptions() {
        return {};
    }
    // 取得已选应用配置，允许在设置应用之前使用原生基础能力。
    getAppConfig() {
        try {
            return AppConfig.getAppConfig();
        }
        catch (_a) {
            return undefined;
        }
    }
    // 返回渠道的激励视频广告位 ID。
    getRewardAdUnitId(_config) {
        return undefined;
    }
    // 返回渠道的插屏广告位 ID。
    getInterstitialAdUnitId(_config) {
        return undefined;
    }
    // 返回渠道的默认订阅模板 ID。
    getSubscriptionTemplateIds(_config) {
        return undefined;
    }
    // 将调用方的分享参数交给原生渠道。
    getSharePayload(options = {}) {
        return options;
    }
    // 从已配置的分享模板中为当前分享选取一个模板。
    getTemplateSharePayload(options) {
        var _a;
        const templates = (_a = this.getAppConfig()) === null || _a === void 0 ? void 0 : _a.dyShareIds;
        if (!(templates === null || templates === void 0 ? void 0 : templates.length)) {
            return Object.assign({ channel: "invite" }, options);
        }
        const templateId = templates[Math.floor(Math.random() * templates.length)];
        return Object.assign({ channel: "invite", templateId }, options);
    }
    // 展示原生广告，首次失败时先加载一次再重试。
    showAd(ad) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                yield ad.show();
            }
            catch (error) {
                if (!ad.load) {
                    throw error;
                }
                yield ad.load();
                yield ad.show();
            }
        });
    }
    // 仅结算当前广告对象上的待处理激励请求。
    finishRewardAd(request, complete) {
        if (this.m_rewardRequest === request) {
            this.m_rewardRequest = undefined;
            request.callback(complete);
        }
    }
}
