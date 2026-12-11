import type { AppConfigItem } from "../AppConfig.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { PlatformData, PlatformLaunchOptions } from "./PlatformSdk.js";
export declare class PlatformBytedance extends PlatformBase {
    private m_logManager?;
    constructor(onEvent?: PlatformEventHandler);
    setFrameRate(frameRate: number): void;
    checkSideBar(): boolean;
    checkDesktop(): boolean;
    getFeedGameChannel(): number;
    checkFeedSubscribeStatus(callback?: PlatformResultCallback): void;
    log(...args: unknown[]): void;
    protected logWarn(message: string, ...args: unknown[]): void;
    protected readInitialLaunchOptions(): PlatformLaunchOptions | undefined;
    protected registerNativeEvents(): void;
    protected getSubscriptionTemplateIds(config?: AppConfigItem): string[] | undefined;
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined;
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined;
    protected getSharePayload(options?: PlatformData): PlatformData;
}
