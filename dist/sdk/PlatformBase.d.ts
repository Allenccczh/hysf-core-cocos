import type { AppConfigItem } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { SdkEvent } from "./SdkEvent.js";
import type { NativeSdk, PlatformAuthState, PlatformData, PlatformLaunchOptions, PlatformRequest, PlatformUpdateManager } from "./PlatformSdk.js";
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
export declare abstract class PlatformBase {
    readonly platformType: PLATFORM_TYPE;
    protected readonly m_sdk?: NativeSdk;
    protected m_launchOptions?: PlatformLaunchOptions;
    protected m_safeArea: PlatformSafeArea;
    private readonly m_onEvent?;
    private readonly m_showListeners;
    private m_rewardAd?;
    private m_interstitialAd?;
    private m_rewardRequest?;
    private m_rewardTimeout?;
    private m_adInProgress;
    private m_nativeInitialized;
    private m_lastShowInfo;
    enterScene?: string;
    protected constructor(platformType: PLATFORM_TYPE, sdk?: NativeSdk, onEvent?: PlatformEventHandler);
    initNative(): void;
    get safeArea(): PlatformSafeArea;
    get lastShowInfo(): PlatformShowInfo;
    addShowListener(listener: PlatformShowListener): () => void;
    removeShowListener(listener: PlatformShowListener): void;
    login(interactive?: boolean): Promise<string>;
    autoLogin(): boolean;
    setFrameRate(frameRate: number): void;
    checkScene(callback: PlatformResultCallback): void;
    checkSidebarAvailableAsync(): Promise<boolean>;
    navigateToScene(options?: PlatformRequest): void;
    navigateToSidebarAsync(options?: PlatformData): Promise<boolean>;
    showRewardAd(callback: PlatformResultCallback): void;
    showInterstitialAd(callback?: PlatformResultCallback): void;
    shareApp(callback?: PlatformResultCallback, options?: PlatformData): void;
    authorize(options: PlatformRequest & {
        scope: string;
    }): void;
    checkAuthorize(scope: string, callback: (state: PlatformAuthState) => void): void;
    openSetting(options?: PlatformRequest): void;
    getUserInfo(onSuccess?: (info: PlatformData) => void, onFail?: (error: unknown) => void): void;
    requestSubscribeMessage(options?: PlatformRequest & {
        tmplIds?: string[];
    }): void;
    checkSubscribe(callback: PlatformResultCallback): void;
    setUserCloudStorage(key: string, value: string): void;
    checkshortcut(options?: PlatformRequest): void;
    addshortcut(options?: PlatformRequest): void;
    checkSideBar(): boolean;
    isFromSidebar(): boolean;
    checkDesktop(): boolean;
    getInviterSync(): string | number;
    vibrateShort(): void;
    savePictureToAlbum(path: string, options?: PlatformRequest): void;
    getUpdateManager(): PlatformUpdateManager | undefined;
    restartMiniProgramSync(): void;
    RestartMiniProgramSync(): void;
    reportScene(sceneID: number, cost: number): void;
    log(...args: unknown[]): void;
    protected get logPrefix(): string;
    protected logInfo(message: string, ...args: unknown[]): void;
    protected logWarn(message: string, ...args: unknown[]): void;
    protected readInitialLaunchOptions(): PlatformLaunchOptions | undefined;
    protected registerNativeEvents(): void;
    protected onShow(): void;
    protected updateLaunchOptions(options?: PlatformLaunchOptions): void;
    protected refreshShowInfo(): void;
    protected getRewardAdCloseTimeoutMs(): number;
    protected emit(event: SdkEvent, payload?: unknown): void;
    protected getLoginOptions(): {
        force?: boolean;
    };
    protected getAppConfig(): AppConfigItem | undefined;
    protected supportsInterstitialAd(): boolean;
    protected getRewardAdUnitId(_config?: AppConfigItem): string | undefined;
    protected getInterstitialAdUnitId(_config?: AppConfigItem): string | undefined;
    protected getSubscriptionTemplateIds(_config?: AppConfigItem): string[] | undefined;
    protected getSharePayload(options?: PlatformData): PlatformData;
    protected getTemplateSharePayload(options: PlatformData): PlatformData;
    private showAd;
    private finishRewardAd;
    private startRewardAdTimeout;
    private clearRewardAdTimeout;
    private prepareAds;
    private ensureRewardAd;
    private ensureInterstitialAd;
    private disposeRewardAd;
    private disposeInterstitialAd;
    private notifyShowListeners;
}
