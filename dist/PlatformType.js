import { sys } from "cc";
export var PLATFORM_TYPE;
(function (PLATFORM_TYPE) {
    PLATFORM_TYPE[PLATFORM_TYPE["WINDOWS"] = 0] = "WINDOWS";
    PLATFORM_TYPE[PLATFORM_TYPE["WEBMOBILE"] = 1] = "WEBMOBILE";
    PLATFORM_TYPE[PLATFORM_TYPE["BYTEDANCE"] = 2] = "BYTEDANCE";
    PLATFORM_TYPE[PLATFORM_TYPE["WECHAT"] = 3] = "WECHAT";
    PLATFORM_TYPE[PLATFORM_TYPE["BILIBILI"] = 4] = "BILIBILI";
    PLATFORM_TYPE[PLATFORM_TYPE["KUAISHOU"] = 5] = "KUAISHOU";
})(PLATFORM_TYPE || (PLATFORM_TYPE = {}));
// 按 Creator 平台和小游戏运行环境识别当前渠道。
export function getRuntimePlatformType() {
    switch (sys.platform) {
        case "BYTEDANCE_MINI_GAME":
            return PLATFORM_TYPE.BYTEDANCE;
        case "MOBILE_BROWSER":
            return PLATFORM_TYPE.WEBMOBILE;
        case "WECHAT_GAME":
            if (typeof window !== "undefined" && window.bl) {
                return PLATFORM_TYPE.BILIBILI;
            }
            if (typeof KSGameGlobal !== "undefined") {
                return PLATFORM_TYPE.KUAISHOU;
            }
            return PLATFORM_TYPE.WECHAT;
        default:
            return PLATFORM_TYPE.WINDOWS;
    }
}
// 识别当前平台，并向接入项目取得该平台的配置地址。
export function initConfig(getConfigUrl) {
    const platform = getRuntimePlatformType();
    return { platform, configUrl: getConfigUrl(platform) };
}
