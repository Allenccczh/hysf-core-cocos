import { AppConfig } from "../AppConfig.js";
import type { AppConfigItem } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { SdkEvent } from "./SdkEvent.js";
import type {
    NativeAd,
    NativeSdk,
    PlatformAuthState,
    PlatformData,
    PlatformLaunchOptions,
    PlatformRequest,
    PlatformUpdateManager,
} from "./PlatformSdk.js";

export interface PlatformSafeArea {
    /** 可用安全区域的上边界，单位为像素。 */
    top: number;
    /** 可用安全区域的下边界，单位为像素。 */
    bottom: number;
}

export type PlatformEventHandler = (event: SdkEvent, payload?: unknown) => void;
export type PlatformResultCallback = (success: boolean) => void;

interface AdSlot {
    id: string;
    ad: NativeAd;
}

interface RewardRequest {
    ad: NativeAd;
    callback: PlatformResultCallback;
    displayed: boolean;
}

// 实现小游戏渠道共有的原生能力和事件转发。
export abstract class PlatformBase {
    protected readonly m_sdk?: NativeSdk;
    protected m_launchOptions?: PlatformLaunchOptions;
    protected m_safeArea: PlatformSafeArea = { top: 0, bottom: 0 };
    private readonly m_onEvent?: PlatformEventHandler;
    private m_rewardAd?: AdSlot;
    private m_interstitialAd?: AdSlot;
    private m_rewardRequest?: RewardRequest;
    private m_nativeInitialized = false;
    public enterScene?: string;

    // 保存渠道标识、原生 API 与接入方的事件入口。
    protected constructor(public readonly platformType: PLATFORM_TYPE, sdk?: NativeSdk, onEvent?: PlatformEventHandler) {
        this.m_sdk = sdk;
        this.m_onEvent = onEvent;
    }

    // 读取启动场景并注册一次渠道的显示回调。
    public initNative(): void {
        if (this.m_nativeInitialized) {
            return;
        }
        this.m_nativeInitialized = true;
        this.updateLaunchOptions(this.m_sdk?.getLaunchOptionsSync?.());
        this.registerNativeEvents();
    }

    // 返回当前渠道的安全区域坐标。
    public get safeArea(): PlatformSafeArea {
        return this.m_safeArea;
    }

    // 向原生 SDK 获取登录码。
    public login(): Promise<string> {
        const sdk = this.m_sdk;
        if (!sdk?.login) {
            return Promise.reject(new Error("Native login is unavailable on this platform."));
        }
        return new Promise((resolve, reject) => {
            sdk.login?.({
                ...this.getLoginOptions(),
                success: ({ code }) => code ? resolve(code) : reject(new Error("Native login did not return a code.")),
                fail: reject,
            });
        });
    }

    // 判断平台是否支持原生登录。
    public autoLogin(): boolean {
        return typeof this.m_sdk?.login === "function";
    }

    // 设置支持的原生首选帧率。
    public setFrameRate(frameRate: number): void {
        this.m_sdk?.setPreferredFramesPerSecond?.(frameRate);
    }

    // 查询原生侧边栏入口是否可用。
    public checkScene(callback: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        if (!sdk?.checkScene) {
            callback(false);
            return;
        }
        sdk.checkScene({ scene: "sidebar", success: ({ isExist }) => callback(isExist === true), fail: () => callback(false) });
    }

    // 跳转到原生侧边栏场景。
    public navigateToScene(options: PlatformRequest = {}): void {
        this.m_sdk?.navigateToScene?.({ scene: "sidebar", ...options });
    }

    // 播放配置的激励广告，并在关闭或失败后回调一次结果。
    public showRewardAd(callback: PlatformResultCallback): void {
        if (this.m_rewardRequest) {
            callback(false);
            return;
        }

        const sdk = this.m_sdk;
        const adUnitId = this.getRewardAdUnitId(this.getAppConfig());
        if (!adUnitId || !sdk?.createRewardedVideoAd) {
            callback(false);
            return;
        }

        let ad: NativeAd | undefined;
        try {
            if (this.m_rewardAd?.id !== adUnitId) {
                const nativeAd = sdk.createRewardedVideoAd({ adUnitId });
                if (nativeAd) {
                    nativeAd.onClose((result) => {
                        const request = this.m_rewardRequest;
                        if (request?.ad === nativeAd) {
                            this.finishRewardAd(request, result === undefined || result.isEnded === true);
                        }
                    });
                    nativeAd.onError?.(() => {
                        const request = this.m_rewardRequest;
                        if (request?.ad === nativeAd && request.displayed) {
                            this.finishRewardAd(request, false);
                        }
                    });
                    this.m_rewardAd = { id: adUnitId, ad: nativeAd };
                } else {
                    this.m_rewardAd = undefined;
                }
            }
            ad = this.m_rewardAd?.ad;
        } catch {
            callback(false);
            return;
        }
        if (!ad) {
            callback(false);
            return;
        }

        const request = { ad, callback, displayed: false };
        this.m_rewardRequest = request;
        void this.showAd(ad).then(
            () => { request.displayed = true; },
            () => this.finishRewardAd(request, false),
        );
    }

    // 展示当前配置的原生插屏广告。
    public showInterstitialAd(callback?: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        const adUnitId = this.getInterstitialAdUnitId(this.getAppConfig());
        if (!adUnitId || !sdk?.createInterstitialAd) {
            callback?.(false);
            return;
        }

        try {
            if (this.m_interstitialAd?.id !== adUnitId) {
                const ad = sdk.createInterstitialAd({ adUnitId });
                this.m_interstitialAd = ad ? { id: adUnitId, ad } : undefined;
            }
            const ad = this.m_interstitialAd?.ad;
            if (!ad) {
                callback?.(false);
                return;
            }
            void this.showAd(ad).then(() => callback?.(true), () => callback?.(false));
        } catch {
            callback?.(false);
        }
    }

    // 打开原生分享，调用方可补充分享参数。
    public shareApp(callback?: PlatformResultCallback, options: PlatformData = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.shareAppMessage) {
            callback?.(false);
            return;
        }
        const payload = this.getSharePayload(options);
        sdk.shareAppMessage({
            ...payload,
            success: (result) => {
                this.emit(SdkEvent.SHARE_APP, result);
                callback?.(true);
            },
            fail: () => callback?.(false),
        });
    }

    // 请求原生权限，结果交给调用方回调处理。
    public authorize(options: PlatformRequest & { scope: string }): void {
        this.m_sdk?.authorize?.(options);
    }

    // 查询原生授权状态，0 表示已授权，1 表示未设置，2 表示拒绝。
    public checkAuthorize(scope: string, callback: (state: PlatformAuthState) => void): void {
        const sdk = this.m_sdk;
        if (!sdk?.getSetting) {
            callback(1);
            return;
        }
        sdk.getSetting({
            success: ({ authSetting }) => {
                const setting = authSetting?.[scope];
                callback(setting === true ? 0 : setting === false ? 2 : 1);
            },
            fail: () => callback(1),
        });
    }

    // 打开原生授权设置页面。
    public openSetting(options: PlatformRequest = {}): void {
        this.m_sdk?.openSetting?.(options);
    }

    // 获取原生用户资料并转发授权完成通知。
    public getUserInfo(onSuccess?: (info: PlatformData) => void, onFail?: (error: unknown) => void): void {
        const sdk = this.m_sdk;
        if (!sdk?.getUserInfo) {
            onFail?.(new Error("Native user info is unavailable on this platform."));
            return;
        }
        sdk.getUserInfo({
            success: ({ userInfo }) => {
                if (userInfo) {
                    this.emit(SdkEvent.AUTHORIZE_FINISH, userInfo);
                    onSuccess?.(userInfo);
                } else {
                    onFail?.(new Error("Native SDK did not return user info."));
                }
            },
            fail: onFail,
        });
    }

    // 请求配置中的原生订阅消息模板。
    public requestSubscribeMessage(options?: PlatformRequest & { tmplIds?: string[] }): void {
        const tmplIds = options?.tmplIds ?? this.getSubscriptionTemplateIds(this.getAppConfig());
        if (tmplIds?.length) {
            this.m_sdk?.requestSubscribeMessage?.({ ...options, tmplIds });
        }
    }

    // 查询原生订阅是否需要引导，无法获取状态时返回 false。
    public checkSubscribe(callback: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        if (!sdk?.requestSubscribeMessage || !sdk.getSetting) {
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
    public setUserCloudStorage(key: string, value: string): void {
        this.m_sdk?.setUserCloudStorage?.({ KVDataList: [{ key, value }] });
    }

    // 查询原生快捷方式状态。
    public checkshortcut(options: PlatformRequest = {}): void {
        this.m_sdk?.checkShortcut?.(options);
    }

    // 添加原生快捷方式并转发成功通知。
    public addshortcut(options: PlatformRequest = {}): void {
        this.m_sdk?.addShortcut?.({
            ...options,
            success: (result) => {
                this.emit(SdkEvent.ADD_DESKTOP, result);
                options.success?.(result);
            },
        });
    }

    // 判断当前启动入口是否为侧边栏。
    public checkSideBar(): boolean {
        return false;
    }

    // 判断当前启动入口是否为桌面快捷方式。
    public checkDesktop(): boolean {
        return false;
    }

    // 读取启动参数中的邀请人标识。
    public getInviterSync(): string | number {
        return this.m_launchOptions?.query?.inviter ?? 0;
    }

    // 发起一次原生短振动。
    public vibrateShort(): void {
        this.m_sdk?.vibrateShort?.();
    }

    // 将本地图片或原生下载后的网络图片保存到相册。
    public savePictureToAlbum(path: string, options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.saveImageToPhotosAlbum) {
            options.fail?.(new Error("Native photo album is unavailable on this platform."));
            return;
        }
        if (!/^https?:\/\//i.test(path)) {
            sdk.saveImageToPhotosAlbum({ ...options, filePath: path });
            return;
        }
        if (!sdk.downloadFile) {
            options.fail?.(new Error("Native file download is unavailable on this platform."));
            return;
        }
        sdk.downloadFile({
            url: path,
            success: ({ tempFilePath, statusCode }) => {
                if (tempFilePath && (statusCode === undefined || (statusCode >= 200 && statusCode < 300))) {
                    sdk.saveImageToPhotosAlbum?.({ ...options, filePath: tempFilePath });
                } else {
                    options.fail?.(new Error("Native image download failed."));
                }
            },
            fail: options.fail,
        });
    }

    // 获取原生版本更新管理器，供接入项目控制更新时机。
    public getUpdateManager(): PlatformUpdateManager | undefined {
        return this.m_sdk?.getUpdateManager?.();
    }

    // 调用渠道的原生重启接口。
    public restartMiniProgramSync(): void {
        this.m_sdk?.restartMiniProgramSync?.();
    }

    // 兼容参考项目中已有的重启调用名称。
    public RestartMiniProgramSync(): void {
        this.restartMiniProgramSync();
    }

    // 向原生渠道报告调用方指定的场景与耗时。
    public reportScene(sceneID: number, cost: number): void {
        this.m_sdk?.reportScene?.({ sceneId: sceneID, costTime: cost });
    }

    // 将平台调试信息输出到控制台。
    public log(...args: unknown[]): void {
        console.log(...args);
    }

    // 注册通用前台回调和渠道所需的原生通知。
    protected registerNativeEvents(): void {
        this.m_sdk?.onShow?.((options) => {
            this.updateLaunchOptions(options);
            this.onShow();
            this.emit(SdkEvent.CHECK_SCENE, options);
        });
    }

    // 供需要处理回前台结果的渠道覆盖。
    protected onShow(): void {}

    // 保存原生启动参数和当前入口场景。
    protected updateLaunchOptions(options?: PlatformLaunchOptions): void {
        this.m_launchOptions = options;
        this.enterScene = options?.scene === undefined ? undefined : String(options.scene);
    }

    // 向接入项目转发一条渠道 SDK 通知。
    protected emit(event: SdkEvent, payload?: unknown): void {
        this.m_onEvent?.(event, payload);
    }

    // 返回原生登录需要的渠道选项。
    protected getLoginOptions(): { force?: boolean } {
        return {};
    }

    // 取得已选应用配置，允许在设置应用之前使用原生基础能力。
    protected getAppConfig(): AppConfigItem | undefined {
        try {
            return AppConfig.getAppConfig();
        } catch {
            return undefined;
        }
    }

    // 返回渠道的激励视频广告位 ID。
    protected getRewardAdUnitId(_config?: AppConfigItem): string | undefined {
        return undefined;
    }

    // 返回渠道的插屏广告位 ID。
    protected getInterstitialAdUnitId(_config?: AppConfigItem): string | undefined {
        return undefined;
    }

    // 返回渠道的默认订阅模板 ID。
    protected getSubscriptionTemplateIds(_config?: AppConfigItem): string[] | undefined {
        return undefined;
    }

    // 将调用方的分享参数交给原生渠道。
    protected getSharePayload(options: PlatformData = {}): PlatformData {
        return options;
    }

    // 从已配置的分享模板中为当前分享选取一个模板。
    protected getTemplateSharePayload(options: PlatformData): PlatformData {
        const templates = this.getAppConfig()?.dyShareIds;
        if (!templates?.length) {
            return { channel: "invite", ...options };
        }
        const templateId = templates[Math.floor(Math.random() * templates.length)];
        return { channel: "invite", templateId, ...options };
    }

    // 展示原生广告，首次失败时先加载一次再重试。
    private async showAd(ad: NativeAd): Promise<void> {
        try {
            await ad.show();
        } catch (error) {
            if (!ad.load) {
                throw error;
            }
            await ad.load();
            await ad.show();
        }
    }

    // 仅结算当前广告对象上的待处理激励请求。
    private finishRewardAd(request: RewardRequest, complete: boolean): void {
        if (this.m_rewardRequest === request) {
            this.m_rewardRequest = undefined;
            request.callback(complete);
        }
    }
}
