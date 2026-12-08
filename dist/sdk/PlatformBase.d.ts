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
export type PlatformEventHandler = (event: SdkEvent, payload?: unknown) => void;
export type PlatformResultCallback = (success: boolean) => void;
export declare abstract class PlatformBase {
    readonly platformType: PLATFORM_TYPE;
    protected readonly m_sdk?: NativeSdk;
    protected m_launchOptions?: PlatformLaunchOptions;
    protected m_safeArea: PlatformSafeArea;
    private readonly m_onEvent?;
    private m_rewardAd?;
    private m_interstitialAd?;
    private m_rewardRequest?;
    private m_nativeInitialized;
    enterScene?: string;
    protected constructor(platformType: PLATFORM_TYPE, sdk?: NativeSdk, onEvent?: PlatformEventHandler);
    initNative(): void;
    get safeArea(): PlatformSafeArea;
    login(): Promise<string>;
    autoLogin(): boolean;
    setFrameRate(frameRate: number): void;
    checkScene(callback: PlatformResultCallback): void;
    navigateToScene(options?: PlatformRequest): void;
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
    checkDesktop(): boolean;
    getInviterSync(): string | number;
    vibrateShort(): void;
    savePictureToAlbum(path: string, options?: PlatformRequest): void;
    getUpdateManager(): PlatformUpdateManager | undefined;
    restartMiniProgramSync(): void;
    RestartMiniProgramSync(): void;
    reportScene(sceneID: number, cost: number): void;
    log(...args: unknown[]): void;
    protected registerNativeEvents(): void;
    protected onShow(): void;
    protected updateLaunchOptions(options?: PlatformLaunchOptions): void;
    protected emit(event: SdkEvent, payload?: unknown): void;
    protected getLoginOptions(): {
        force?: boolean;
    };
    protected getAppConfig(): AppConfigItem | undefined;
    protected getRewardAdUnitId(_config?: AppConfigItem): string | undefined;
    protected getInterstitialAdUnitId(_config?: AppConfigItem): string | undefined;
    protected getSubscriptionTemplateIds(_config?: AppConfigItem): string[] | undefined;
    protected getSharePayload(options?: PlatformData): PlatformData;
    protected getTemplateSharePayload(options: PlatformData): PlatformData;
    private showAd;
    private finishRewardAd;
}
