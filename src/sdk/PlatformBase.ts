import { AppConfig } from "../AppConfig.js";
import type { AppConfigItem } from "../AppConfig.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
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

export interface PlatformShowInfo {
    /** 平台报告的入口场景码；无值时为空字符串。 */
    readonly scene: string;
    /** 宿主透传的启动来源标识（如抖音的 homepage）；无值时为空字符串。 */
    readonly launchFrom: string;
    /** 宿主透传的入口位置标识（如抖音的 sidebar_card）；无值时为空字符串。 */
    readonly location: string;
    /** 指示本次进入是否来源于侧边栏入口。 */
    readonly isFromSidebar: boolean;
}

export type PlatformShowListener = (info: PlatformShowInfo) => void;
export type PlatformEventHandler = (event: SdkEvent, payload?: unknown) => void;
export type PlatformResultCallback = (success: boolean) => void;

interface RewardAdSlot {
    id: string;
    ad: NativeAd;
    onLoad: () => void;
    onClose: (result?: { isEnded?: boolean }) => void;
    onError: (error: unknown) => void;
}

interface InterstitialAdSlot {
    id: string;
    ad: NativeAd;
    onLoad: () => void;
    onError: (error: unknown) => void;
}

interface RewardRequest {
    ad: NativeAd;
    callback: PlatformResultCallback;
    displayed: boolean;
}

const DEFAULT_REWARD_AD_CLOSE_TIMEOUT_MS = 90_000;

// 规范化可选字符串字段，缺失时返回空字符串。
function readNormalizedText(value: unknown): string {
    if (typeof value === "string") {
        return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
    }
    return "";
}

// 在 Node 环境下解除定时器对进程退出的阻塞，浏览器环境下安全跳过。
function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
    const handle = timer as unknown as { unref?: () => void };
    handle.unref?.();
}

// 实现小游戏渠道共有的原生能力和事件转发。
export abstract class PlatformBase {
    protected readonly m_sdk?: NativeSdk;
    protected m_launchOptions?: PlatformLaunchOptions;
    protected m_safeArea: PlatformSafeArea = { top: 0, bottom: 0 };
    private readonly m_onEvent?: PlatformEventHandler;
    private readonly m_showListeners = new Set<PlatformShowListener>();
    private m_rewardAd?: RewardAdSlot;
    private m_interstitialAd?: InterstitialAdSlot;
    private m_rewardRequest?: RewardRequest;
    private m_rewardTimeout?: ReturnType<typeof setTimeout>;
    private m_adInProgress = false;
    private m_nativeInitialized = false;
    private m_lastShowInfo: PlatformShowInfo = { scene: "", launchFrom: "", location: "", isFromSidebar: false };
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
        this.logInfo("SDK 初始化开始。");
        this.updateLaunchOptions(this.readInitialLaunchOptions());
        this.refreshShowInfo();
        this.logInfo(
            `冷启动场景已记录。scene=${this.m_lastShowInfo.scene}, launchFrom=${this.m_lastShowInfo.launchFrom}, location=${this.m_lastShowInfo.location}, isFromSidebar=${this.m_lastShowInfo.isFromSidebar}。`,
        );
        this.registerNativeEvents();
        this.prepareAds();
        this.logInfo("SDK 初始化成功。");
    }

    // 返回当前渠道的安全区域坐标。
    public get safeArea(): PlatformSafeArea {
        return this.m_safeArea;
    }

    // 返回最近一次冷启动或切回前台的入口场景快照。
    public get lastShowInfo(): PlatformShowInfo {
        return this.m_lastShowInfo;
    }

    // 订阅小游戏切回前台后的入口信息刷新事件，返回取消订阅函数。
    public addShowListener(listener: PlatformShowListener): () => void {
        this.m_showListeners.add(listener);
        return () => this.removeShowListener(listener);
    }

    // 退订小游戏切回前台事件。
    public removeShowListener(listener: PlatformShowListener): void {
        this.m_showListeners.delete(listener);
    }

    // 向原生 SDK 获取登录码。
    public login(interactive?: boolean): Promise<string> {
        this.logInfo("登录开始。");
        const sdk = this.m_sdk;
        if (!sdk?.login) {
            const error = new Error("Native login is unavailable on this platform.");
            this.logWarn("登录失败：当前平台不支持原生登录。", error);
            return Promise.reject(error);
        }
        const options = this.getLoginOptions();
        if (interactive !== undefined && (this.platformType === PLATFORM_TYPE.BYTEDANCE || this.platformType === PLATFORM_TYPE.KUAISHOU)) {
            options.force = interactive;
        }
        return new Promise((resolve, reject) => {
            sdk.login?.({
                ...options,
                success: ({ code }) => {
                    if (code) {
                        this.logInfo("登录成功。");
                        resolve(code);
                    } else {
                        const error = new Error("Native login did not return a code.");
                        this.logWarn("登录失败：SDK 未返回登录码。", error);
                        reject(error);
                    }
                },
                fail: (error) => {
                    this.logWarn("登录失败。", error);
                    reject(error);
                },
            });
        });
    }

    // 判断平台是否支持原生登录。
    public autoLogin(): boolean {
        return typeof this.m_sdk?.login === "function";
    }

    // 设置支持的原生首选帧率。
    public setFrameRate(frameRate: number): void {
        if (!this.m_sdk?.setPreferredFramesPerSecond) {
            this.logWarn(`设置帧率跳过（${frameRate}）：当前平台不支持原生帧率接口。`);
            return;
        }
        this.logInfo(`设置原生首选帧率为 ${frameRate}。`);
        this.m_sdk.setPreferredFramesPerSecond(frameRate);
    }

    // 查询原生侧边栏入口是否可用。
    public checkScene(callback: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        if (!sdk?.checkScene) {
            this.logWarn("检查侧边栏入口失败：当前平台不支持原生侧边栏检测。");
            callback(false);
            return;
        }
        this.logInfo("检查侧边栏入口开始。");
        sdk.checkScene({
            scene: "sidebar",
            success: ({ isExist }) => {
                const available = isExist === true;
                this.logInfo(`检查侧边栏入口完成。可用=${available}。`);
                callback(available);
            },
            fail: (error) => {
                this.logWarn("检查侧边栏入口失败。", error);
                callback(false);
            },
        });
    }

    // 异步查询当前宿主是否支持侧边栏入口场景。
    public checkSidebarAvailableAsync(): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            this.checkScene(resolve);
        }).catch((error) => {
            this.logWarn("检查侧边栏入口失败。", error);
            return false;
        });
    }

    // 跳转到原生侧边栏场景。
    public navigateToScene(options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.navigateToScene) {
            const error = new Error("Native sidebar navigation is unavailable on this platform.");
            this.logWarn("跳转侧边栏失败：当前平台不支持侧边栏入口。", error);
            options.fail?.(error);
            return;
        }
        sdk.navigateToScene({
            scene: "sidebar",
            ...options,
            fail: (error) => {
                this.logWarn("跳转侧边栏失败。", error);
                options.fail?.(error);
            },
        });
    }

    // 异步请求宿主跳转到侧边栏入口场景，不支持或失败时返回 false。
    public navigateToSidebarAsync(options: PlatformData = {}): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            let settled = false;
            const finish = (result: boolean): void => {
                if (!settled) {
                    settled = true;
                    resolve(result);
                }
            };
            this.navigateToScene({
                ...options,
                success: () => {
                    this.logInfo("跳转侧边栏成功。");
                    finish(true);
                },
                fail: () => finish(false),
            });
        }).catch((error) => {
            this.logWarn("跳转侧边栏失败。", error);
            return false;
        });
    }

    // 播放配置的激励广告，并在关闭或失败后回调一次结果。
    public showRewardAd(callback: PlatformResultCallback): void {
        this.logInfo("激励广告请求开始。");
        if (this.m_adInProgress || this.m_rewardRequest) {
            this.logWarn("激励广告请求被拒绝：已有广告正在播放。");
            callback(false);
            return;
        }

        const ad = this.ensureRewardAd();
        if (!ad) {
            callback(false);
            return;
        }

        const request: RewardRequest = { ad, callback, displayed: false };
        this.m_adInProgress = true;
        this.m_rewardRequest = request;
        this.logInfo("激励广告展示开始。");
        void this.showAd(ad).then(
            () => {
                if (this.m_rewardRequest !== request) {
                    return;
                }
                request.displayed = true;
                this.logInfo("激励广告展示成功。");
                this.startRewardAdTimeout(request);
            },
            (error) => {
                this.logWarn("激励广告展示失败。", error);
                this.disposeRewardAd(ad);
                this.finishRewardAd(request, false);
            },
        );
    }

    // 展示当前配置的原生插屏广告。
    public showInterstitialAd(callback?: PlatformResultCallback): void {
        this.logInfo("插屏广告请求开始。");
        if (this.m_adInProgress || this.m_rewardRequest) {
            this.logWarn("插屏广告请求被拒绝：已有广告正在播放。");
            callback?.(false);
            return;
        }

        const ad = this.ensureInterstitialAd();
        if (!ad) {
            callback?.(false);
            return;
        }

        try {
            this.m_adInProgress = true;
            this.logInfo("插屏广告展示开始。");
            void this.showAd(ad).then(
                () => {
                    this.m_adInProgress = false;
                    this.logInfo("插屏广告展示成功。");
                    callback?.(true);
                },
                (error) => {
                    this.m_adInProgress = false;
                    this.logWarn("插屏广告展示失败。", error);
                    this.disposeInterstitialAd(ad);
                    callback?.(false);
                },
            );
        } catch (error) {
            this.m_adInProgress = false;
            this.logWarn("插屏广告展示异常。", error);
            this.disposeInterstitialAd(ad);
            callback?.(false);
        }
    }

    // 打开原生分享，调用方可补充分享参数；不阻塞后续重复拉起。
    public shareApp(callback?: PlatformResultCallback, options: PlatformData = {}): void {
        this.logInfo("分享请求开始。");
        const sdk = this.m_sdk;
        if (!sdk?.shareAppMessage) {
            this.logWarn("分享请求失败：当前平台不支持原生分享。");
            callback?.(false);
            return;
        }

        const payload = this.getSharePayload(options);
        let settled = false;
        const finish = (success: boolean): void => {
            if (!settled) {
                settled = true;
                callback?.(success);
            }
        };

        try {
            sdk.shareAppMessage({
                ...payload,
                success: (result) => {
                    this.logInfo("分享成功。", result);
                    this.emit(SdkEvent.SHARE_APP, result);
                    finish(true);
                },
                fail: (error) => {
                    this.logWarn("分享失败或取消。", error);
                    finish(false);
                },
                cancel: (result) => {
                    this.logInfo("分享已取消。", result);
                    finish(false);
                },
                complete: (result) => {
                    if (!settled) {
                        this.logInfo("分享流程结束。", result);
                        finish(false);
                    }
                },
            });
        } catch (error) {
            this.logWarn("调用原生分享异常。", error);
            finish(false);
        }
    }

    // 请求原生权限，结果交给调用方回调处理。
    public authorize(options: PlatformRequest & { scope: string }): void {
        const sdk = this.m_sdk;
        if (!sdk?.authorize) {
            const error = new Error("Native authorize is unavailable on this platform.");
            this.logWarn(`请求授权失败（${options.scope}）：当前平台不支持原生授权接口。`, error);
            options.fail?.(error);
            return;
        }
        this.logInfo(`请求授权开始（${options.scope}）。`);
        sdk.authorize({
            ...options,
            success: (result) => {
                this.logInfo(`请求授权成功（${options.scope}）。`);
                options.success?.(result);
            },
            fail: (error) => {
                this.logWarn(`请求授权失败（${options.scope}）。`, error);
                options.fail?.(error);
            },
        });
    }

    // 查询原生授权状态，0 表示已授权，1 表示未设置，2 表示拒绝。
    public checkAuthorize(scope: string, callback: (state: PlatformAuthState) => void): void {
        const sdk = this.m_sdk;
        if (!sdk?.getSetting) {
            this.logWarn(`查询授权状态失败（${scope}）：当前平台不支持 getSetting。`);
            callback(1);
            return;
        }
        this.logInfo(`查询授权状态开始（${scope}）。`);
        sdk.getSetting({
            success: ({ authSetting }) => {
                const setting = authSetting?.[scope];
                const state: PlatformAuthState = setting === true ? 0 : setting === false ? 2 : 1;
                this.logInfo(`查询授权状态完成（${scope}）。状态=${state}。`);
                callback(state);
            },
            fail: (error) => {
                this.logWarn(`查询授权状态失败（${scope}）。`, error);
                callback(1);
            },
        });
    }

    // 打开原生授权设置页面。
    public openSetting(options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.openSetting) {
            const error = new Error("Native openSetting is unavailable on this platform.");
            this.logWarn("打开授权设置失败：当前平台不支持 openSetting。", error);
            options.fail?.(error);
            return;
        }
        this.logInfo("打开授权设置开始。");
        sdk.openSetting({
            ...options,
            success: (result) => {
                this.logInfo("打开授权设置成功。");
                options.success?.(result);
            },
            fail: (error) => {
                this.logWarn("打开授权设置失败。", error);
                options.fail?.(error);
            },
        });
    }

    // 获取原生用户资料并转发授权完成通知。
    public getUserInfo(onSuccess?: (info: PlatformData) => void, onFail?: (error: unknown) => void): void {
        const sdk = this.m_sdk;
        if (!sdk?.getUserInfo) {
            const error = new Error("Native user info is unavailable on this platform.");
            this.logWarn("获取用户信息失败：当前平台不支持 getUserInfo。", error);
            onFail?.(error);
            return;
        }
        this.logInfo("获取用户信息开始。");
        sdk.getUserInfo({
            success: ({ userInfo }) => {
                if (userInfo) {
                    this.logInfo("获取用户信息成功。");
                    this.emit(SdkEvent.AUTHORIZE_FINISH, userInfo);
                    onSuccess?.(userInfo);
                } else {
                    const error = new Error("Native SDK did not return user info.");
                    this.logWarn("获取用户信息失败：SDK 未返回 userInfo。", error);
                    onFail?.(error);
                }
            },
            fail: (error) => {
                this.logWarn("获取用户信息失败。", error);
                onFail?.(error);
            },
        });
    }

    // 请求配置中的原生订阅消息模板。
    public requestSubscribeMessage(options?: PlatformRequest & { tmplIds?: string[] }): void {
        const sdk = this.m_sdk;
        if (!sdk?.requestSubscribeMessage) {
            const error = new Error("Native subscribe message is unavailable on this platform.");
            this.logWarn("请求订阅消息失败：当前平台不支持 requestSubscribeMessage。", error);
            options?.fail?.(error);
            return;
        }
        const tmplIds = options?.tmplIds ?? this.getSubscriptionTemplateIds(this.getAppConfig());
        if (!tmplIds?.length) {
            const error = new Error("No subscription template IDs configured.");
            this.logWarn("请求订阅消息失败：未配置订阅消息模板 ID。", error);
            options?.fail?.(error);
            return;
        }
        this.logInfo(`请求订阅消息开始。模板数量=${tmplIds.length}。`);
        sdk.requestSubscribeMessage({
            ...options,
            tmplIds,
            success: (result) => {
                this.logInfo("请求订阅消息完成。");
                options?.success?.(result);
            },
            fail: (error) => {
                this.logWarn("请求订阅消息失败。", error);
                options?.fail?.(error);
            },
        });
    }

    // 查询原生订阅是否需要引导，无法获取状态时返回 false。
    public checkSubscribe(callback: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        if (!sdk?.requestSubscribeMessage || !sdk.getSetting) {
            this.logWarn("查询订阅状态失败：当前平台不支持订阅消息状态查询。");
            callback(false);
            return;
        }
        this.logInfo("查询订阅状态开始。");
        sdk.getSetting({
            withSubscriptions: true,
            success: ({ subscriptionsSetting }) => {
                const needGuide = subscriptionsSetting == null;
                this.logInfo(`查询订阅状态完成。需要引导=${needGuide}。`);
                callback(needGuide);
            },
            fail: (error) => {
                this.logWarn("查询订阅状态失败。", error);
                callback(false);
            },
        });
    }

    // 写入渠道支持的用户云存储。
    public setUserCloudStorage(key: string, value: string): void {
        const sdk = this.m_sdk;
        if (!sdk?.setUserCloudStorage) {
            this.logWarn(`写入云存储跳过（${key}）：当前平台不支持 setUserCloudStorage。`);
            return;
        }
        this.logInfo(`写入云存储开始（${key}）。`);
        sdk.setUserCloudStorage({
            KVDataList: [{ key, value }],
            success: () => this.logInfo(`写入云存储成功（${key}）。`),
            fail: (error) => this.logWarn(`写入云存储失败（${key}）。`, error),
        });
    }

    // 查询原生快捷方式状态。
    public checkshortcut(options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.checkShortcut) {
            const error = new Error("Native shortcut check is unavailable on this platform.");
            this.logWarn("查询桌面快捷方式失败：当前平台不支持 checkShortcut。", error);
            options.fail?.(error);
            return;
        }
        this.logInfo("查询桌面快捷方式开始。");
        sdk.checkShortcut({
            ...options,
            success: (result) => {
                this.logInfo("查询桌面快捷方式完成。", result);
                options.success?.(result);
            },
            fail: (error) => {
                this.logWarn("查询桌面快捷方式失败。", error);
                options.fail?.(error);
            },
        });
    }

    // 添加原生快捷方式并转发成功通知。
    public addshortcut(options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.addShortcut) {
            const error = new Error("Native addShortcut is unavailable on this platform.");
            this.logWarn("添加桌面快捷方式失败：当前平台不支持 addShortcut。", error);
            options.fail?.(error);
            return;
        }
        this.logInfo("添加桌面快捷方式开始。");
        sdk.addShortcut({
            ...options,
            success: (result) => {
                this.logInfo("添加桌面快捷方式成功。", result);
                this.emit(SdkEvent.ADD_DESKTOP, result);
                options.success?.(result);
            },
            fail: (error) => {
                this.logWarn("添加桌面快捷方式失败。", error);
                options.fail?.(error);
            },
        });
    }

    // 判断当前启动入口是否为侧边栏。
    public checkSideBar(): boolean {
        return false;
    }

    // 判断最近一次冷启动或切回前台是否来源于侧边栏入口。
    public isFromSidebar(): boolean {
        return this.checkSideBar();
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
        if (!this.m_sdk?.vibrateShort) {
            this.logWarn("短振动跳过：当前平台不支持 vibrateShort。");
            return;
        }
        this.logInfo("触发原生短振动。");
        this.m_sdk.vibrateShort();
    }

    // 将本地图片或原生下载后的网络图片保存到相册。
    public savePictureToAlbum(path: string, options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.saveImageToPhotosAlbum) {
            const error = new Error("Native photo album is unavailable on this platform.");
            this.logWarn("保存图片到相册失败：当前平台不支持相册接口。", error);
            options.fail?.(error);
            return;
        }
        this.logInfo(`保存图片到相册开始（${path}）。`);
        if (!/^https?:\/\//i.test(path)) {
            sdk.saveImageToPhotosAlbum({
                ...options,
                filePath: path,
                success: (result) => {
                    this.logInfo("保存图片到相册成功。");
                    options.success?.(result);
                },
                fail: (error) => {
                    this.logWarn("保存图片到相册失败。", error);
                    options.fail?.(error);
                },
            });
            return;
        }
        if (!sdk.downloadFile) {
            const error = new Error("Native file download is unavailable on this platform.");
            this.logWarn("保存网络图片失败：当前平台不支持 downloadFile。", error);
            options.fail?.(error);
            return;
        }
        sdk.downloadFile({
            url: path,
            success: ({ tempFilePath, statusCode }) => {
                if (tempFilePath && (statusCode === undefined || (statusCode >= 200 && statusCode < 300))) {
                    sdk.saveImageToPhotosAlbum?.({
                        ...options,
                        filePath: tempFilePath,
                        success: (result) => {
                            this.logInfo("下载并保存图片到相册成功。");
                            options.success?.(result);
                        },
                        fail: (error) => {
                            this.logWarn("保存已下载图片到相册失败。", error);
                            options.fail?.(error);
                        },
                    });
                } else {
                    const error = new Error("Native image download failed.");
                    this.logWarn("下载图片失败，无法保存到相册。", error);
                    options.fail?.(error);
                }
            },
            fail: (error) => {
                this.logWarn("下载图片失败。", error);
                options.fail?.(error);
            },
        });
    }

    // 获取原生版本更新管理器，供接入项目控制更新时机。
    public getUpdateManager(): PlatformUpdateManager | undefined {
        const manager = this.m_sdk?.getUpdateManager?.();
        if (!manager) {
            this.logWarn("获取更新管理器失败：当前平台不支持 getUpdateManager。");
            return undefined;
        }
        this.logInfo("已获取原生版本更新管理器。");
        return manager;
    }

    // 调用渠道的原生重启接口。
    public restartMiniProgramSync(): void {
        if (!this.m_sdk?.restartMiniProgramSync) {
            this.logWarn("重启小游戏跳过：当前平台不支持 restartMiniProgramSync。");
            return;
        }
        this.logInfo("调用原生重启小游戏。");
        this.m_sdk.restartMiniProgramSync();
    }

    // 兼容参考项目中已有的重启调用名称。
    public RestartMiniProgramSync(): void {
        this.restartMiniProgramSync();
    }

    // 向原生渠道报告调用方指定的场景与耗时。
    public reportScene(sceneID: number, cost: number): void {
        if (!this.m_sdk?.reportScene) {
            this.logWarn(`上报场景跳过（sceneID=${sceneID}, cost=${cost}）：当前平台不支持 reportScene。`);
            return;
        }
        this.logInfo(`上报场景开始（sceneID=${sceneID}, cost=${cost}）。`);
        this.m_sdk.reportScene({ sceneId: sceneID, costTime: cost });
    }

    // 将平台调试信息通过 CoreLog 的 Platform 分类输出。
    public log(...args: unknown[]): void {
        CoreLog.log(LogCategory.Platform, ...args);
    }

    // 标识通用平台日志所属的渠道。
    protected get logPrefix(): string {
        return `[Core.Platform] ${PLATFORM_TYPE[this.platformType]}`;
    }

    // 输出带渠道前缀的普通诊断日志。
    protected logInfo(message: string, ...args: unknown[]): void {
        this.log(`${this.logPrefix} ${message}`, ...args);
    }

    // 输出带渠道前缀的警告日志，并保留附加对象或异常上下文。
    protected logWarn(message: string, ...args: unknown[]): void {
        CoreLog.warn(LogCategory.Platform, `${this.logPrefix} ${message}`, ...args);
    }

    // 读取冷启动参数，供需要补充宿主应用信息的渠道覆盖。
    protected readInitialLaunchOptions(): PlatformLaunchOptions | undefined {
        try {
            return this.m_sdk?.getLaunchOptionsSync?.();
        } catch (error) {
            this.logWarn("读取冷启动参数失败。", error);
            return undefined;
        }
    }

    // 注册通用前台回调和渠道所需的原生通知。
    protected registerNativeEvents(): void {
        this.m_sdk?.onShow?.((options) => {
            this.updateLaunchOptions(options);
            this.refreshShowInfo();
            this.logInfo(
                `切回前台。scene=${this.m_lastShowInfo.scene}, launchFrom=${this.m_lastShowInfo.launchFrom}, location=${this.m_lastShowInfo.location}, isFromSidebar=${this.m_lastShowInfo.isFromSidebar}。`,
            );
            this.onShow();
            this.notifyShowListeners(this.m_lastShowInfo);
            this.emit(SdkEvent.CHECK_SCENE, options);
        });
    }

    // 供需要处理回前台结果的渠道覆盖。
    protected onShow(): void {}

    // 保存原生启动参数和当前入口场景。
    protected updateLaunchOptions(options?: PlatformLaunchOptions): void {
        this.m_launchOptions = options;
        this.enterScene = options?.scene === undefined ? undefined : String(options.scene);
        this.refreshShowInfo();
    }

    // 依据最新的启动参数与渠道侧边栏规则刷新不可变入口快照。
    protected refreshShowInfo(): void {
        const launchFrom = readNormalizedText(this.m_launchOptions?.launchFrom) || readNormalizedText(this.m_launchOptions?.launch_from);
        const location = readNormalizedText(this.m_launchOptions?.location);
        this.m_lastShowInfo = {
            scene: readNormalizedText(this.enterScene),
            launchFrom,
            location,
            isFromSidebar: this.checkSideBar(),
        };
    }

    // 返回激励广告展示后的关闭等待超时时长（毫秒）。
    protected getRewardAdCloseTimeoutMs(): number {
        return DEFAULT_REWARD_AD_CLOSE_TIMEOUT_MS;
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

    // 指示当前渠道适配器是否支持原生插屏广告。
    protected supportsInterstitialAd(): boolean {
        return typeof this.m_sdk?.createInterstitialAd === "function";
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
            this.clearRewardAdTimeout();
            this.m_rewardRequest = undefined;
            this.m_adInProgress = false;
            request.callback(complete);
        }
    }

    // 为已展示的激励广告启动关闭超时保护，防止宿主漏发回调导致永久卡死。
    private startRewardAdTimeout(request: RewardRequest): void {
        this.clearRewardAdTimeout();
        const timeoutMs = this.getRewardAdCloseTimeoutMs();
        if (timeoutMs <= 0) {
            return;
        }
        const timer = setTimeout(() => {
            if (this.m_rewardRequest === request) {
                this.logWarn(`激励广告等待关闭回调超时（${timeoutMs}ms），重置广告状态。`);
                this.disposeRewardAd(request.ad);
                this.finishRewardAd(request, false);
            }
        }, timeoutMs);
        unrefTimer(timer);
        this.m_rewardTimeout = timer;
    }

    // 清除当前激励广告的超时定时器。
    private clearRewardAdTimeout(): void {
        if (this.m_rewardTimeout !== undefined) {
            clearTimeout(this.m_rewardTimeout);
            this.m_rewardTimeout = undefined;
        }
    }

    // 在具备原生 SDK 的小游戏渠道启动时预初始化激励与插屏广告。
    private prepareAds(): void {
        if (!this.m_sdk) {
            return;
        }
        if (typeof this.m_sdk.createRewardedVideoAd === "function") {
            this.ensureRewardAd();
        }
        if (this.supportsInterstitialAd()) {
            this.ensureInterstitialAd();
        }
    }

    // 复用已初始化的激励广告实例，缺失或广告位变更时创建并记录初始化日志。
    private ensureRewardAd(): NativeAd | undefined {
        const sdk = this.m_sdk;
        if (!sdk?.createRewardedVideoAd) {
            this.logWarn("激励广告初始化失败：当前平台不支持原生激励广告。");
            return undefined;
        }
        const adUnitId = this.getRewardAdUnitId(this.getAppConfig())?.trim();
        if (!adUnitId) {
            this.logWarn("激励广告初始化失败：未配置当前平台的激励广告位 ID。");
            return undefined;
        }
        if (this.m_rewardAd?.id === adUnitId) {
            return this.m_rewardAd.ad;
        }

        this.logInfo(`激励广告初始化开始。adUnitId=${adUnitId}`);
        this.disposeRewardAd();
        try {
            const nativeAd = sdk.createRewardedVideoAd({ adUnitId });
            if (!nativeAd) {
                this.logWarn("激励广告初始化失败：SDK 未创建广告对象。");
                return undefined;
            }
            const onLoad = (): void => {
                this.logInfo("激励广告加载完成。");
            };
            const onClose = (result?: { isEnded?: boolean }): void => {
                const request = this.m_rewardRequest;
                if (request?.ad === nativeAd) {
                    const completed = result === undefined || result.isEnded === true;
                    this.logInfo(`激励广告关闭。完整观看=${completed}。`);
                    this.finishRewardAd(request, completed);
                }
            };
            const onError = (error: unknown): void => {
                this.logWarn("激励广告 SDK 回调失败。", error);
                const request = this.m_rewardRequest;
                if (request?.ad === nativeAd && request.displayed) {
                    this.disposeRewardAd(nativeAd);
                    this.finishRewardAd(request, false);
                }
            };
            nativeAd.onLoad?.(onLoad);
            nativeAd.onClose(onClose);
            nativeAd.onError?.(onError);
            this.m_rewardAd = { id: adUnitId, ad: nativeAd, onLoad, onClose, onError };
            this.logInfo("激励广告初始化成功。");
            return nativeAd;
        } catch (error) {
            this.logWarn("激励广告初始化失败。", error);
            this.disposeRewardAd();
            return undefined;
        }
    }

    // 复用已初始化的插屏广告实例，缺失或广告位变更时创建并记录初始化日志。
    private ensureInterstitialAd(): NativeAd | undefined {
        const sdk = this.m_sdk;
        if (!this.supportsInterstitialAd() || !sdk?.createInterstitialAd) {
            this.logWarn("插屏广告初始化失败：当前平台不支持原生插屏广告。");
            return undefined;
        }
        const adUnitId = this.getInterstitialAdUnitId(this.getAppConfig())?.trim();
        if (!adUnitId) {
            this.logWarn("插屏广告初始化失败：未配置当前平台的插屏广告位 ID。");
            return undefined;
        }
        if (this.m_interstitialAd?.id === adUnitId) {
            return this.m_interstitialAd.ad;
        }

        this.logInfo(`插屏广告初始化开始。adUnitId=${adUnitId}`);
        this.disposeInterstitialAd();
        try {
            const nativeAd = sdk.createInterstitialAd({ adUnitId });
            if (!nativeAd) {
                this.logWarn("插屏广告初始化失败：SDK 未创建广告对象。");
                return undefined;
            }
            const onLoad = (): void => {
                this.logInfo("插屏广告加载完成。");
            };
            const onError = (error: unknown): void => {
                this.logWarn("插屏广告 SDK 回调失败。", error);
            };
            nativeAd.onLoad?.(onLoad);
            nativeAd.onError?.(onError);
            this.m_interstitialAd = { id: adUnitId, ad: nativeAd, onLoad, onError };
            this.logInfo("插屏广告初始化成功。");
            return nativeAd;
        } catch (error) {
            this.logWarn("插屏广告初始化失败。", error);
            this.disposeInterstitialAd();
            return undefined;
        }
    }

    // 清理并释放缓存的激励广告实例，便于下次请求重建。
    private disposeRewardAd(target?: NativeAd): void {
        const slot = this.m_rewardAd;
        if (!slot || (target && slot.ad !== target)) {
            return;
        }
        this.m_rewardAd = undefined;
        try {
            slot.ad.offLoad?.(slot.onLoad);
            slot.ad.offClose?.(slot.onClose);
            slot.ad.offError?.(slot.onError);
            slot.ad.destroy?.();
        } catch (error) {
            this.logWarn("释放激励广告实例失败。", error);
        }
    }

    // 清理并释放缓存的插屏广告实例，便于下次请求重建。
    private disposeInterstitialAd(target?: NativeAd): void {
        const slot = this.m_interstitialAd;
        if (!slot || (target && slot.ad !== target)) {
            return;
        }
        this.m_interstitialAd = undefined;
        try {
            slot.ad.offLoad?.(slot.onLoad);
            slot.ad.offError?.(slot.onError);
            slot.ad.destroy?.();
        } catch (error) {
            this.logWarn("释放插屏广告实例失败。", error);
        }
    }

    // 安全派发回前台快照，隔离单个监听者异常。
    private notifyShowListeners(info: PlatformShowInfo): void {
        for (const listener of [...this.m_showListeners]) {
            try {
                listener(info);
            } catch (error) {
                this.logWarn("处理切回前台监听失败。", error);
            }
        }
    }
}
