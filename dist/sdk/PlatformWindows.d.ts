import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformResultCallback } from "./PlatformBase.js";
export declare class PlatformInfoWindows extends PlatformBase {
    constructor(platform?: PLATFORM_TYPE.WINDOWS | PLATFORM_TYPE.WEBMOBILE);
    showRewardAd(callback: PlatformResultCallback): void;
    shareApp(callback?: PlatformResultCallback): void;
}
