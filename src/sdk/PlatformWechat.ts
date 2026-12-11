import { game } from "cc";
import type { AppConfigItem } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { NativeSdk, PlatformData, PlatformUserInfoButton } from "./PlatformSdk.js";
import { SdkEvent } from "./SdkEvent.js";

declare const wx: NativeSdk | undefined;

const DESKTOP_SCENE = "1023";
const SHARE_SUCCESS_INTERVAL_MS = 4000;
const SHARE_PENDING_TIMEOUT_MS = 60_000;

// 实现微信小游戏特有的原生能力。
export class PlatformWechat extends PlatformBase {
    private static readonly m_interstitialAdEnabled = false;
    private m_pendingShare?: {
        startedAt: number;
        callback: PlatformResultCallback;
        timeout?: ReturnType<typeof setTimeout>;
    };

    // 绑定微信运行环境的原生 API。
    public constructor(onEvent?: PlatformEventHandler) {
        super(PLATFORM_TYPE.WECHAT, typeof wx === "undefined" ? undefined : wx, onEvent);
    }

    // 同时更新 Creator 和微信的首选帧率。
    public setFrameRate(frameRate: number): void {
        game.frameRate = frameRate;
        super.setFrameRate(frameRate);
    }

    // 微信插屏当前已禁用，直接记录诊断并返回 false。
    public showInterstitialAd(callback?: PlatformResultCallback): void {
        if (!PlatformWechat.m_interstitialAdEnabled) {
            this.logInfo("插屏广告请求开始。");
            this.logWarn("插屏广告请求失败：微信插屏广告当前已禁用。");
            callback?.(false);
            return;
        }
        super.showInterstitialAd(callback);
    }

    // 按原生分享返回前台的时长估算分享结果。
    public shareApp(callback?: PlatformResultCallback, options: PlatformData = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.shareAppMessage) {
            this.logWarn("分享请求失败：当前环境不支持微信原生分享。");
            callback?.(false);
            return;
        }
        if (this.m_pendingShare) {
            this.logWarn("分享请求被拒绝：已有待结算的微信分享。");
            callback?.(false);
            return;
        }

        const payload = this.getSharePayload(options);
        if (callback) {
            const timeout = setTimeout(() => {
                this.logWarn("微信分享等待切回前台超时，自动结束待处理状态。");
                this.finishShare(false);
            }, this.getSharePendingTimeoutMs());
            (timeout as unknown as { unref?: () => void }).unref?.();
            this.m_pendingShare = { startedAt: Date.now(), callback, timeout };
        }
        try {
            sdk.shareAppMessage(payload);
        } catch (error) {
            this.logWarn("调用微信原生分享失败。", error);
            this.finishShare(false);
            return;
        }
        this.emit(SdkEvent.SHARE_APP, payload);
    }

    // 判断微信小游戏是否从桌面入口启动。
    public checkDesktop(): boolean {
        return this.enterScene === DESKTOP_SCENE;
    }

    // 查询微信小游戏是否已被用户添加。
    public checkIsAddedToMyMiniProgram(callback: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        if (!sdk?.checkIsAddedToMyMiniProgram) {
            callback(false);
            return;
        }
        sdk.checkIsAddedToMyMiniProgram({ success: ({ added }) => callback(added === true), fail: () => callback(false) });
    }

    // 使用调用方的原生布局参数创建微信用户资料授权按钮。
    public createUserInfoButton(options: PlatformData): PlatformUserInfoButton | undefined {
        const button = this.m_sdk?.createUserInfoButton?.(options);
        button?.onTap(({ userInfo }) => {
            if (userInfo) {
                this.emit(SdkEvent.AUTHORIZE_FINISH, userInfo);
            }
        });
        return button;
    }

    // 将微信原生音频中断回调交给接入项目处理。
    public registerAudioInterruption(onBegin: () => void, onEnd: () => void): void {
        this.m_sdk?.onAudioInterruptionBegin?.(onBegin);
        this.m_sdk?.onAudioInterruptionEnd?.(onEnd);
    }

    // 读取微信安全区并注册分享和收藏通知。
    protected registerNativeEvents(): void {
        super.registerNativeEvents();
        const sdk = this.m_sdk;
        const safeArea = sdk?.getWindowInfo?.()?.safeArea;
        if (safeArea) {
            this.m_safeArea = { top: safeArea.top, bottom: safeArea.bottom };
        }
        sdk?.showShareMenu?.({ menus: ["shareAppMessage", "shareTimeline"] });
        sdk?.onShareAppMessage?.(() => {
            const payload = this.getSharePayload();
            this.emit(SdkEvent.SHARE_APP, payload);
            return payload;
        });
        sdk?.onShareTimeline?.(() => {
            this.emit(SdkEvent.SHARE_TIMELINE);
            return {};
        });
        sdk?.onAddToFavorites?.(() => {
            this.emit(SdkEvent.ADD_TO_FAVORITES);
            return {};
        });
    }

    // 回到前台时结算微信分享回调。
    protected onShow(): void {
        const pendingShare = this.m_pendingShare;
        if (pendingShare) {
            this.finishShare(Date.now() - pendingShare.startedAt >= SHARE_SUCCESS_INTERVAL_MS);
        }
    }

    // 从同一下标取得配对的微信分享图片参数。
    protected getSharePayload(options: PlatformData = {}): PlatformData {
        const config = this.getAppConfig();
        const ids = config?.shareIds ?? [];
        const urls = config?.shareUrl ?? [];
        const count = Math.min(ids.length, urls.length);
        if (count === 0) {
            return options;
        }
        const index = Math.floor(Math.random() * count);
        return { imageUrlId: ids[index], imageUrl: urls[index], ...options };
    }

    // 读取微信激励视频广告位。
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.wechatAdID;
    }

    // 微信插屏广告当前已禁用，启动阶段不预初始化插屏实例。
    protected supportsInterstitialAd(): boolean {
        return PlatformWechat.m_interstitialAdEnabled && super.supportsInterstitialAd();
    }

    // 读取微信插屏广告位。
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.wechatIAdID;
    }

    // 读取微信订阅消息模板列表。
    protected getSubscriptionTemplateIds(config?: AppConfigItem): string[] | undefined {
        return config?.tmplIds;
    }

    // 返回微信分享等待切回前台的超时保护时长（毫秒）。
    protected getSharePendingTimeoutMs(): number {
        return SHARE_PENDING_TIMEOUT_MS;
    }

    // 清除待处理分享并回调一次结果。
    private finishShare(success: boolean): void {
        const pending = this.m_pendingShare;
        this.m_pendingShare = undefined;
        if (pending?.timeout !== undefined) {
            clearTimeout(pending.timeout);
        }
        pending?.callback(success);
    }
}
