import type { AppConfigItem } from "../AppConfig.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { PlatformData, PlatformRequest } from "./PlatformSdk.js";
export declare class PlatformKs extends PlatformBase {
    constructor(onEvent?: PlatformEventHandler);
    checkScene(callback: PlatformResultCallback): void;
    checkSideBar(): boolean;
    checkDesktop(): boolean;
    addCommonUse(options?: PlatformRequest): void;
    protected getLoginOptions(): {
        force: boolean;
    };
    protected getSharePayload(options?: PlatformData): PlatformData;
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined;
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined;
}
