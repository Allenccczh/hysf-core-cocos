import { AppConfig } from "../AppConfig.js";
import { getRuntimePlatformType, PLATFORM_TYPE } from "../PlatformType.js";

const CONTENT_GAME_ID_QUERY_KEY = "contentGameID";
const CONTENT_PLATFORM_QUERY_KEY = "contentPlatform";
const CONTENT_GAME_ID_STORAGE_KEY = "hysf.contentGameID";
const CONTENT_PLATFORM_STORAGE_KEY = "hysf.contentPlatform";

// 提供网页内容预览所用的游戏 ID 和渠道覆盖。
export class ContentVariant {
    private static m_localContentGameID: number | null = null;
    private static m_localContentPlatformType: PLATFORM_TYPE | null = null;

    // 设置本地内容使用的游戏 ID，传入 null 清除覆盖。
    public static set localContentGameID(value: number | null) {
        this.m_localContentGameID = value;
    }

    // 设置本地内容使用的平台，传入 null 清除覆盖。
    public static set localContentPlatformType(value: PLATFORM_TYPE | null) {
        this.m_localContentPlatformType = value;
    }

    // 返回当前内容变体的游戏 ID。
    public static getGameID(): number {
        if (!this.canUseLocalOverride(getRuntimePlatformType())) {
            return AppConfig.getGameID();
        }
        return this.m_localContentGameID
            ?? this.readOverride(CONTENT_GAME_ID_QUERY_KEY, CONTENT_GAME_ID_STORAGE_KEY, this.parseGameID)
            ?? AppConfig.getGameID();
    }

    // 返回当前内容变体的平台。
    public static getPlatformType(): PLATFORM_TYPE {
        const platform = getRuntimePlatformType();
        if (!this.canUseLocalOverride(platform)) {
            return platform;
        }
        return this.m_localContentPlatformType
            ?? this.readOverride(CONTENT_PLATFORM_QUERY_KEY, CONTENT_PLATFORM_STORAGE_KEY, this.parsePlatformType)
            ?? platform;
    }

    // 判断游戏 ID 与平台是否都匹配当前内容变体。
    public static isVariant(gameID: number, platformType: PLATFORM_TYPE): boolean {
        return this.getGameID() === gameID && this.getPlatformType() === platformType;
    }

    // 判断当前运行环境是否允许覆盖内容配置。
    private static canUseLocalOverride(platform: PLATFORM_TYPE): boolean {
        return platform === PLATFORM_TYPE.WINDOWS || platform === PLATFORM_TYPE.WEBMOBILE;
    }

    // 优先读取有效的 URL 参数，再读取浏览器存储。
    private static readOverride<T>(queryKey: string, storageKey: string, parse: (value: string) => T | null): T | null {
        if (typeof window === "undefined") {
            return null;
        }

        try {
            const query = new URLSearchParams(window.location.search).get(queryKey)?.trim();
            if (query) {
                const value = parse(query);
                if (value !== null) {
                    return value;
                }
            }
        } catch {
            // URL 接口不可用时仍可读取浏览器存储。
        }

        try {
            const value = window.localStorage.getItem(storageKey)?.trim();
            return value ? parse(value) : null;
        } catch {
            return null;
        }
    }

    // 将预览参数转换为正整数游戏 ID。
    private static parseGameID(value: string): number | null {
        const gameID = Math.floor(Number(value));
        return Number.isFinite(gameID) && gameID > 0 ? gameID : null;
    }

    // 识别平台名称、常用简称及已有的平台枚举值。
    private static parsePlatformType(value: string): PLATFORM_TYPE | null {
        switch (value.toLowerCase().replace(/[\s_-]/g, "")) {
            case "bytedance":
            case "byte":
            case "douyin":
            case "tt":
                return PLATFORM_TYPE.BYTEDANCE;
            case "wechat":
            case "weixin":
            case "wx":
                return PLATFORM_TYPE.WECHAT;
            case "bilibili":
            case "bl":
                return PLATFORM_TYPE.BILIBILI;
            case "kuaishou":
            case "ks":
                return PLATFORM_TYPE.KUAISHOU;
            case "windows":
            case "desktop":
            case "editor":
                return PLATFORM_TYPE.WINDOWS;
            case "webmobile":
            case "mobile":
            case "web":
                return PLATFORM_TYPE.WEBMOBILE;
            default: {
                const platform = Number(value);
                return Number.isInteger(platform) && platform >= PLATFORM_TYPE.WINDOWS && platform <= PLATFORM_TYPE.KUAISHOU
                    ? platform as PLATFORM_TYPE
                    : null;
            }
        }
    }
}
