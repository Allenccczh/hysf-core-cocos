import type { AppConfigItem } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler, PlatformResultCallback } from "./PlatformBase.js";
import type { NativeSdk, PlatformData, PlatformRequest } from "./PlatformSdk.js";

declare const ks: NativeSdk | undefined;

const SIDEBAR_SCENE = "011023";
const DESKTOP_SOURCES = new Set(["retention_desk_ios", "retention_apk", "shortcut_app"]);

// 实现快手小游戏特有的原生能力。
export class PlatformKs extends PlatformBase {
    // 绑定快手运行环境的原生 API。
    public constructor(onEvent?: PlatformEventHandler) {
        super(PLATFORM_TYPE.KUAISHOU, typeof ks === "undefined" ? undefined : ks, onEvent);
    }

    // 查询快手侧边栏入口是否可用。
    public checkScene(callback: PlatformResultCallback): void {
        const sdk = this.m_sdk;
        if (!sdk?.checkSliderBarIsAvailable) {
            callback(false);
            return;
        }
        sdk.checkSliderBarIsAvailable({
            success: ({ isExist }) => callback(isExist === true),
            fail: (error) => {
                this.logWarn("检查快手侧边栏入口失败。", error);
                callback(false);
            },
        });
    }

    // 判断快手小游戏是否从侧边栏进入。
    public checkSideBar(): boolean {
        return this.enterScene === SIDEBAR_SCENE;
    }

    // 判断快手小游戏是否由桌面快捷方式拉起。
    public checkDesktop(): boolean {
        return DESKTOP_SOURCES.has(this.m_launchOptions?.from ?? this.enterScene ?? "");
    }

    // 将小游戏添加到快手的常用入口。
    public addCommonUse(options: PlatformRequest = {}): void {
        const sdk = this.m_sdk;
        if (!sdk?.addCommonUse) {
            const error = new Error("Native addCommonUse is unavailable on this platform.");
            this.logWarn("添加快手常用入口失败：当前平台不支持 addCommonUse。", error);
            options.fail?.(error);
            return;
        }
        this.logInfo("添加快手常用入口开始。");
        sdk.addCommonUse({
            ...options,
            success: (result) => {
                this.logInfo("添加快手常用入口成功。", result);
                options.success?.(result);
            },
            fail: (error) => {
                this.logWarn("添加快手常用入口失败。", error);
                options.fail?.(error);
            },
        });
    }

    // 请求快手原生登录时使用强制登录模式。
    protected getLoginOptions(): { force: boolean } {
        return { force: true };
    }

    // 选取快手分享模板并合并调用方参数。
    protected getSharePayload(options: PlatformData = {}): PlatformData {
        return this.getTemplateSharePayload(options);
    }

    // 优先读取新字段，兼容旧配置中的快手激励视频广告位。
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.ksAdID ?? config?.KsAdID;
    }

    // 优先读取新字段，兼容旧配置中的快手插屏广告位。
    protected getInterstitialAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.ksIAdID ?? config?.KsIAdID;
    }
}
