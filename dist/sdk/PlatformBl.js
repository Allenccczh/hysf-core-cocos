import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
const SIDEBAR_SCENE = "021036";
const DESKTOP_SCENE = "10002";
// 实现哔哩哔哩小游戏特有的原生能力。
export class PlatformBl extends PlatformBase {
    // 绑定哔哩哔哩运行环境的原生 API。
    constructor(onEvent) {
        const sdk = typeof bl === "undefined"
            ? (typeof window === "undefined" ? undefined : window.bl)
            : bl;
        super(PLATFORM_TYPE.BILIBILI, sdk, onEvent);
    }
    // 判断哔哩哔哩小游戏是否从侧边栏进入。
    checkSideBar() {
        return this.enterScene === SIDEBAR_SCENE;
    }
    // 判断哔哩哔哩小游戏是否从桌面进入。
    checkDesktop() {
        return this.enterScene === DESKTOP_SCENE;
    }
    // 退出当前哔哩哔哩小游戏。
    leaveMiniGame(options = {}) {
        var _a, _b;
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.exitMiniProgram) === null || _b === void 0 ? void 0 : _b.call(_a, options);
    }
    // 沿用哔哩哔哩渠道通过退出交由宿主重新拉起的做法。
    restartMiniProgramSync() {
        this.leaveMiniGame();
    }
    // 打开哔哩哔哩原生分享菜单。
    registerNativeEvents() {
        var _a, _b;
        super.registerNativeEvents();
        (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.showShareMenu) === null || _b === void 0 ? void 0 : _b.call(_a, { withShareTicket: true });
    }
    // 哔哩哔哩回前台时可从 query 中读取场景。
    updateLaunchOptions(options) {
        var _a;
        super.updateLaunchOptions(options);
        if (((_a = options === null || options === void 0 ? void 0 : options.query) === null || _a === void 0 ? void 0 : _a.scene) !== undefined) {
            this.enterScene = String(options.query.scene);
            this.refreshShowInfo();
        }
    }
    // 哔哩哔哩适配器当前不提供插屏广告。
    supportsInterstitialAd() {
        return false;
    }
    // 读取哔哩哔哩激励视频广告位。
    getRewardAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.blAdID;
    }
}
