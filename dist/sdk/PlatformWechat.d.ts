import type { AppConfigItem } from "../AppConfig.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { PlatformData, PlatformUserInfoButton } from "./PlatformSdk.js";
export declare class PlatformWechat extends PlatformBase {
    private static readonly m_interstitialAdEnabled;
    private m_pendingShare?;
    constructor(onEvent?: PlatformEventHandler);
    setFrameRate(frameRate: number): void;
    showInterstitialAd(callback?: PlatformResultCallback): void;
    shareApp(callback?: PlatformResultCallback, options?: PlatformData): void;
    checkDesktop(): boolean;
    checkIsAddedToMyMiniProgram(callback: PlatformResultCallback): void;
    createUserInfoButton(options: PlatformData): PlatformUserInfoButton | undefined;
    registerAudioInterruption(onBegin: () => void, onEnd: () => void): void;
    protected registerNativeEvents(): void;
    protected onShow(): void;
    protected getSharePayload(options?: PlatformData): PlatformData;
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined;
    protected supportsInterstitialAd(): boolean;
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined;
    protected getSubscriptionTemplateIds(config?: AppConfigItem): string[] | undefined;
    protected getSharePendingTimeoutMs(): number;
    private finishShare;
}
