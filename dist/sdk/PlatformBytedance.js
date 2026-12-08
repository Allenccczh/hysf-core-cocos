import { game } from "cc";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBase } from "./PlatformBase.js";
import { SdkEvent } from "./SdkEvent.js";
const FEED_SCENE_SUFFIX = "3041";
const SIDEBAR_SCENES = new Set(["021001", "021036", "101001", "101036"]);
const DESKTOP_SCENES = new Set(["021020", "101020"]);
// 实现抖音小游戏特有的原生能力。
export class PlatformBytedance extends PlatformBase {
    // 绑定抖音运行环境的原生 API。
    constructor(onEvent) {
        super(PLATFORM_TYPE.BYTEDANCE, typeof tt === "undefined" ? undefined : tt, onEvent);
    }
    // 同时更新 Creator 和抖音的首选帧率。
    setFrameRate(frameRate) {
        game.frameRate = frameRate;
        super.setFrameRate(frameRate);
    }
    // 判断抖音小游戏是否从侧边栏场景进入。
    checkSideBar() {
        var _a;
        return SIDEBAR_SCENES.has((_a = this.enterScene) !== null && _a !== void 0 ? _a : "");
    }
    // 判断抖音小游戏是否从桌面场景进入。
    checkDesktop() {
        var _a;
        return DESKTOP_SCENES.has((_a = this.enterScene) !== null && _a !== void 0 ? _a : "");
    }
    // 读取抖音信息流入口的渠道值。
    getFeedGameChannel() {
        var _a, _b, _c;
        if (!((_a = this.enterScene) === null || _a === void 0 ? void 0 : _a.endsWith(FEED_SCENE_SUFFIX))) {
            return 0;
        }
        const channel = Number((_c = (_b = this.m_launchOptions) === null || _b === void 0 ? void 0 : _b.query) === null || _c === void 0 ? void 0 : _c.feed_game_channel);
        return Number.isFinite(channel) ? channel : 0;
    }
    // 检查抖音信息流订阅，需要时请求订阅已配置的内容。
    checkFeedSubscribeStatus(callback) {
        var _a;
        const sdk = this.m_sdk;
        const contentIDs = (_a = this.getAppConfig()) === null || _a === void 0 ? void 0 : _a.contentId;
        if (!(sdk === null || sdk === void 0 ? void 0 : sdk.checkFeedSubscribeStatus) || !(contentIDs === null || contentIDs === void 0 ? void 0 : contentIDs.length)) {
            callback === null || callback === void 0 ? void 0 : callback(false);
            return;
        }
        const options = { type: "play", scene: 3 };
        sdk.checkFeedSubscribeStatus(Object.assign(Object.assign({}, options), { success: ({ status }) => {
                if (status) {
                    callback === null || callback === void 0 ? void 0 : callback(true);
                }
                else if (sdk.requestFeedSubscribe) {
                    sdk.requestFeedSubscribe(Object.assign(Object.assign({}, options), { contentIDs, success: () => callback === null || callback === void 0 ? void 0 : callback(true), fail: () => callback === null || callback === void 0 ? void 0 : callback(false) }));
                }
                else {
                    callback === null || callback === void 0 ? void 0 : callback(false);
                }
            }, fail: () => callback === null || callback === void 0 ? void 0 : callback(false) }));
    }
    // 优先使用抖音原生日志管理器输出调试信息。
    log(...args) {
        if (this.m_logManager) {
            this.m_logManager.log(...args);
        }
        else {
            super.log(...args);
        }
    }
    // 注册抖音菜单分享回调。
    registerNativeEvents() {
        var _a, _b, _c, _d;
        super.registerNativeEvents();
        this.m_logManager = (_b = (_a = this.m_sdk) === null || _a === void 0 ? void 0 : _a.getLogManager) === null || _b === void 0 ? void 0 : _b.call(_a, {});
        (_d = (_c = this.m_sdk) === null || _c === void 0 ? void 0 : _c.onShareAppMessage) === null || _d === void 0 ? void 0 : _d.call(_c, () => {
            const payload = this.getSharePayload();
            this.emit(SdkEvent.SHARE_APP, payload);
            return payload;
        });
    }
    // 读取抖音激励视频广告位。
    getRewardAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.byteAdID;
    }
    // 读取抖音插屏广告位。
    getInterstitialAdUnitId(config) {
        return config === null || config === void 0 ? void 0 : config.byteIAdID;
    }
    // 选取抖音分享模板并合并调用方参数。
    getSharePayload(options = {}) {
        return this.getTemplateSharePayload(options);
    }
}
