import type { AppConfigItem } from "../AppConfig.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { PlatformData } from "./PlatformSdk.js";
export declare class PlatformBytedance extends PlatformBase {
    private m_logManager?;
    constructor(onEvent?: PlatformEventHandler);
    setFrameRate(frameRate: number): void;
    checkSideBar(): boolean;
    checkDesktop(): boolean;
    getFeedGameChannel(): number;
    checkFeedSubscribeStatus(callback?: PlatformResultCallback): void;
    log(...args: unknown[]): void;
    protected registerNativeEvents(): void;
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined;
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined;
    protected getSharePayload(options?: PlatformData): PlatformData;
}
