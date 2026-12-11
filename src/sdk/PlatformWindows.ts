import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformResultCallback } from "./PlatformBase.js";

// 提供桌面浏览器和 Creator 编辑器的模拟能力。
export class PlatformInfoWindows extends PlatformBase {
    // 设置浏览器运行环境的平台标识。
    public constructor(platform: PLATFORM_TYPE.WINDOWS | PLATFORM_TYPE.WEBMOBILE = PLATFORM_TYPE.WINDOWS) {
        super(platform);
    }

    // 在浏览器环境中模拟激励广告播放完成。
    public showRewardAd(callback: PlatformResultCallback): void {
        this.logInfo("激励广告请求开始。");
        this.logInfo("激励广告模拟成功。");
        callback(true);
    }

    // 沿用浏览器环境的分享模拟结果。
    public shareApp(callback?: PlatformResultCallback): void {
        this.logInfo("分享请求开始。");
        this.logInfo("分享模拟成功。");
        callback?.(true);
    }
}
