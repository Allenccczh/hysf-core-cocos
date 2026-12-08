import { sys } from "cc";

export enum PLATFORM_TYPE {
    WINDOWS,
    WEBMOBILE,
    BYTEDANCE,
    WECHAT,
    BILIBILI,
    KUAISHOU,
}

declare const KSGameGlobal: unknown;

// 按 Creator 平台和小游戏运行环境识别当前渠道。
export function getRuntimePlatformType(): PLATFORM_TYPE {
    switch (sys.platform) {
        case "BYTEDANCE_MINI_GAME":
            return PLATFORM_TYPE.BYTEDANCE;
        case "MOBILE_BROWSER":
            return PLATFORM_TYPE.WEBMOBILE;
        case "WECHAT_GAME":
            if (typeof window !== "undefined" && (window as Window & { bl?: unknown }).bl) {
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
export function initConfig(getConfigUrl: (platform: PLATFORM_TYPE) => string): { platform: PLATFORM_TYPE; configUrl: string } {
    const platform = getRuntimePlatformType();
    return { platform, configUrl: getConfigUrl(platform) };
}
