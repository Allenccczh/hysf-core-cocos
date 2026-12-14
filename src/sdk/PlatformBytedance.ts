import { game } from "cc";
import type { AppConfigItem } from "../AppConfig.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { NativeSdk, PlatformData, PlatformLaunchOptions } from "./PlatformSdk.js";
import { SdkEvent } from "./SdkEvent.js";

declare const tt: NativeSdk | undefined;

const FEED_SCENE_SUFFIX = "3041";
const SIDEBAR_SCENES = new Set(["021001", "021036", "101001", "101036"]);
const SIDEBAR_LAUNCH_FROM = "homepage";
const SIDEBAR_LOCATION = "sidebar_card";
const DESKTOP_SCENES = new Set(["021020", "101020"]);

// 规范化可选文本字段，缺失或非字符串时返回空字符串。
function normalizeText(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

// 实现抖音小游戏特有的原生能力。
export class PlatformBytedance extends PlatformBase {
    private m_logManager?: ReturnType<NonNullable<NativeSdk["getLogManager"]>>;

    // 绑定抖音运行环境的原生 API。
    public constructor(onEvent?: PlatformEventHandler) {
        super(PLATFORM_TYPE.BYTEDANCE, typeof tt === "undefined" ? undefined : tt, onEvent);
    }

    // 同时更新 Creator 和抖音的首选帧率。
    public setFrameRate(frameRate: number): void {
        game.frameRate = frameRate;
        super.setFrameRate(frameRate);
    }

    // 判断抖音小游戏是否从侧边栏场景或侧边栏卡片入口进入。
    public checkSideBar(): boolean {
        const normalizedScene = this.enterScene?.trim() ?? "";
        if (SIDEBAR_SCENES.has(normalizedScene)) {
            return true;
        }
        const launchFrom = normalizeText(this.m_launchOptions?.launchFrom) || normalizeText(this.m_launchOptions?.launch_from);
        const location = normalizeText(this.m_launchOptions?.location);
        return launchFrom === SIDEBAR_LAUNCH_FROM && location === SIDEBAR_LOCATION;
    }

    // 判断抖音小游戏是否从桌面场景进入。
    public checkDesktop(): boolean {
        return DESKTOP_SCENES.has(this.enterScene ?? "");
    }

    // 读取抖音信息流入口的渠道值。
    public getFeedGameChannel(): number {
        if (!this.enterScene?.endsWith(FEED_SCENE_SUFFIX)) {
            return 0;
        }
        const channel = Number(this.m_launchOptions?.query?.feed_game_channel);
        return Number.isFinite(channel) ? channel : 0;
    }

    // 检查抖音信息流订阅，需要时请求订阅已配置的内容。
    public checkFeedSubscribeStatus(callback?: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        const contentIDs = this.getAppConfig()?.contentId;
        if (!sdk?.checkFeedSubscribeStatus || !contentIDs?.length) {
            callback?.(false);
            return;
        }

        const options = { type: "play", scene: 3 };
        sdk.checkFeedSubscribeStatus({
            ...options,
            success: ({ status }) => {
                if (status) {
                    callback?.(true);
                } else if (sdk.requestFeedSubscribe) {
                    sdk.requestFeedSubscribe({
                        ...options,
                        contentIDs,
                        success: () => callback?.(true),
                        fail: () => callback?.(false),
                    });
                } else {
                    callback?.(false);
                }
            },
            fail: () => callback?.(false),
        });
    }

    // 同时写入抖音原生日志管理器与控制台，受 LogCategory.Platform 开关控制。
    public log(...args: unknown[]): void {
        if (CoreLog.isEnabled(LogCategory.Platform)) {
            this.m_logManager?.log(...args);
        }
        super.log(...args);
    }

    // 警告日志同时写入抖音原生日志管理器与控制台，保留告警级别。
    protected logWarn(message: string, ...args: unknown[]): void {
        if (CoreLog.isEnabled(LogCategory.Platform)) {
            this.m_logManager?.log(`${this.logPrefix} [WARN] ${message}`, ...args);
        }
        super.logWarn(message, ...args);
    }

    // 冷启动时合并 getLaunchOptionsSync 与 getAppInfoSync 的侧边栏来源字段。
    protected readInitialLaunchOptions(): PlatformLaunchOptions | undefined {
        const launchOptions = super.readInitialLaunchOptions();
        let appInfo: PlatformLaunchOptions | undefined;
        try {
            appInfo = this.m_sdk?.getAppInfoSync?.();
        } catch (error) {
            this.logWarn("读取抖音宿主应用信息失败。", error);
        }
        if (!appInfo) {
            return launchOptions;
        }
        const mergedLaunchFrom = normalizeText(launchOptions?.launchFrom) || normalizeText(launchOptions?.launch_from)
            || normalizeText(appInfo.launchFrom) || normalizeText(appInfo.launch_from);
        const mergedLocation = normalizeText(launchOptions?.location) || normalizeText(appInfo.location);
        if (!mergedLaunchFrom && !mergedLocation) {
            return launchOptions;
        }
        return {
            ...launchOptions,
            ...(mergedLaunchFrom ? { launchFrom: mergedLaunchFrom } : {}),
            ...(mergedLocation ? { location: mergedLocation } : {}),
        };
    }

    // 注册抖音菜单分享回调。
    protected registerNativeEvents(): void {
        super.registerNativeEvents();
        this.m_logManager = this.m_sdk?.getLogManager?.({});
        this.m_sdk?.onShareAppMessage?.(() => {
            const payload = this.getSharePayload();
            this.emit(SdkEvent.SHARE_APP, payload);
            return payload;
        });
    }

    // 读取抖音订阅消息模板列表。
    protected getSubscriptionTemplateIds(config?: AppConfigItem): string[] | undefined {
        return config?.dytmplIds;
    }

    // 读取抖音激励视频广告位。
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.byteAdID;
    }

    // 读取抖音插屏广告位。
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.byteIAdID;
    }

    // 选取抖音分享模板并合并调用方参数。
    protected getSharePayload(options: PlatformData = {}): PlatformData {
        return this.getTemplateSharePayload(options);
    }
}
