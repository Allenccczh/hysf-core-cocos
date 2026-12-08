import { game } from "cc";
import type { AppConfigItem } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { NativeSdk, PlatformData } from "./PlatformSdk.js";
import { SdkEvent } from "./SdkEvent.js";

declare const tt: NativeSdk | undefined;

const FEED_SCENE_SUFFIX = "3041";
const SIDEBAR_SCENES = new Set(["021001", "021036", "101001", "101036"]);
const DESKTOP_SCENES = new Set(["021020", "101020"]);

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

    // 判断抖音小游戏是否从侧边栏场景进入。
    public checkSideBar(): boolean {
        return SIDEBAR_SCENES.has(this.enterScene ?? "");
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

    // 优先使用抖音原生日志管理器输出调试信息。
    public log(...args: unknown[]): void {
        if (this.m_logManager) {
            this.m_logManager.log(...args);
        } else {
            super.log(...args);
        }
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
