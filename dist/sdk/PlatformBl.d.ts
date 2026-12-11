import type { AppConfigItem } from "../AppConfig.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler } from "./PlatformBase.js";
import type { PlatformLaunchOptions, PlatformRequest } from "./PlatformSdk.js";
export declare class PlatformBl extends PlatformBase {
    constructor(onEvent?: PlatformEventHandler);
    checkSideBar(): boolean;
    checkDesktop(): boolean;
    leaveMiniGame(options?: PlatformRequest): void;
    restartMiniProgramSync(): void;
    protected registerNativeEvents(): void;
    protected updateLaunchOptions(options?: PlatformLaunchOptions): void;
    protected supportsInterstitialAd(): boolean;
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined;
}
