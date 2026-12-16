import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { HttpJsonRequester } from "../net/HttpJsonRequester.js";
import type { RequestSignal } from "../net/RequestSignal.js";
import { PLATFORM_TYPE } from "../PlatformType.js";

interface RemoteConfig {
    serverUrl?: string;
    portal_wx_url?: string;
    portal_url?: string;
    portal_ks_url?: string;
    portal_bl_url?: string;
}

export interface ConfigResult {
    readonly serverUrl: string;
    readonly portalUrl: string;
}

const PORTAL_KEYS: Partial<Record<PLATFORM_TYPE, keyof RemoteConfig>> = {
    [PLATFORM_TYPE.WECHAT]: "portal_wx_url",
    [PLATFORM_TYPE.BYTEDANCE]: "portal_url",
    [PLATFORM_TYPE.KUAISHOU]: "portal_ks_url",
    [PLATFORM_TYPE.BILIBILI]: "portal_bl_url",
};

// 独立下载远程配置，不修改游戏服或平台状态。
export class ConfigService {
    // 按实际平台选择 Portal 地址，缺失的字段交给调用方按需检查。
    public static async loadAsync(configUrl: string, platform: PLATFORM_TYPE, signal?: RequestSignal): Promise<ConfigResult> {
        if (!configUrl?.trim()) {
            CoreLog.warn(LogCategory.Config, `[ConfigService] ${PLATFORM_TYPE[platform]} 未配置 configUrl，请先配置远程配置地址。`);
            throw new Error("请先配置远程配置地址");
        }
        CoreLog.log(LogCategory.Config, "[ConfigService] 请求远程配置。");
        const config = await HttpJsonRequester.requestJson<RemoteConfig>(configUrl.trim(), {
            method: "GET", timeoutMs: 2000, retryCount: 5, retryIntervalMs: 1000, signal,
        });
        if (!config || typeof config !== "object" || Array.isArray(config)) {
            throw new Error("远程配置必须是 JSON 对象。");
        }
        const key = PORTAL_KEYS[platform];
        const portalUrl = key ? config[key] : undefined;
        const result = { serverUrl: config.serverUrl?.trim() ?? "", portalUrl: portalUrl?.trim() ?? "" };
        CoreLog.log(LogCategory.Config, `[ConfigService] 配置解析成功，平台 ${PLATFORM_TYPE[platform]}。`);
        return result;
    }
}
