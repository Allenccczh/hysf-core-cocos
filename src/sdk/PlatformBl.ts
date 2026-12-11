import type { AppConfigItem } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import type { PlatformEventHandler } from "./PlatformBase.js";
import type { NativeSdk, PlatformLaunchOptions, PlatformRequest } from "./PlatformSdk.js";

declare const bl: NativeSdk | undefined;

const SIDEBAR_SCENE = "021036";
const DESKTOP_SCENE = "10002";

// 实现哔哩哔哩小游戏特有的原生能力。
export class PlatformBl extends PlatformBase {
    // 绑定哔哩哔哩运行环境的原生 API。
    public constructor(onEvent?: PlatformEventHandler) {
        const sdk = typeof bl === "undefined"
            ? (typeof window === "undefined" ? undefined : (window as Window & { bl?: NativeSdk }).bl)
            : bl;
        super(PLATFORM_TYPE.BILIBILI, sdk, onEvent);
    }

    // 判断哔哩哔哩小游戏是否从侧边栏进入。
    public checkSideBar(): boolean {
        return this.enterScene === SIDEBAR_SCENE;
    }

    // 判断哔哩哔哩小游戏是否从桌面进入。
    public checkDesktop(): boolean {
        return this.enterScene === DESKTOP_SCENE;
    }

    // 退出当前哔哩哔哩小游戏。
    public leaveMiniGame(options: PlatformRequest = {}): void {
        this.m_sdk?.exitMiniProgram?.(options);
    }

    // 沿用哔哩哔哩渠道通过退出交由宿主重新拉起的做法。
    public restartMiniProgramSync(): void {
        this.leaveMiniGame();
    }

    // 打开哔哩哔哩原生分享菜单。
    protected registerNativeEvents(): void {
        super.registerNativeEvents();
        this.m_sdk?.showShareMenu?.({ withShareTicket: true });
    }

    // 哔哩哔哩回前台时可从 query 中读取场景。
    protected updateLaunchOptions(options?: PlatformLaunchOptions): void {
        super.updateLaunchOptions(options);
        if (options?.query?.scene !== undefined) {
            this.enterScene = String(options.query.scene);
            this.refreshShowInfo();
        }
    }

    // 哔哩哔哩适配器当前不提供插屏广告。
    protected supportsInterstitialAd(): boolean {
        return false;
    }

    // 读取哔哩哔哩激励视频广告位。
    protected getRewardAdUnitId(config?: AppConfigItem): string | undefined {
        return config?.blAdID;
    }
}
