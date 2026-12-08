import { AppConfig } from "../AppConfig.js";
import { getRuntimePlatformType, PLATFORM_TYPE } from "../PlatformType.js";
const CONTENT_GAME_ID_QUERY_KEY = "contentGameID";
const CONTENT_PLATFORM_QUERY_KEY = "contentPlatform";
const CONTENT_GAME_ID_STORAGE_KEY = "hysf.contentGameID";
const CONTENT_PLATFORM_STORAGE_KEY = "hysf.contentPlatform";
// 提供网页内容预览所用的游戏 ID 和渠道覆盖。
export class ContentVariant {
    // 设置本地内容使用的游戏 ID，传入 null 清除覆盖。
    static set localContentGameID(value) {
        this.m_localContentGameID = value;
    }
    // 设置本地内容使用的平台，传入 null 清除覆盖。
    static set localContentPlatformType(value) {
        this.m_localContentPlatformType = value;
    }
    // 返回当前内容变体的游戏 ID。
    static getGameID() {
        var _a, _b;
        if (!this.canUseLocalOverride(getRuntimePlatformType())) {
            return AppConfig.getGameID();
        }
        return (_b = (_a = this.m_localContentGameID) !== null && _a !== void 0 ? _a : this.readOverride(CONTENT_GAME_ID_QUERY_KEY, CONTENT_GAME_ID_STORAGE_KEY, this.parseGameID)) !== null && _b !== void 0 ? _b : AppConfig.getGameID();
    }
    // 返回当前内容变体的平台。
    static getPlatformType() {
        var _a, _b;
        const platform = getRuntimePlatformType();
        if (!this.canUseLocalOverride(platform)) {
            return platform;
        }
        return (_b = (_a = this.m_localContentPlatformType) !== null && _a !== void 0 ? _a : this.readOverride(CONTENT_PLATFORM_QUERY_KEY, CONTENT_PLATFORM_STORAGE_KEY, this.parsePlatformType)) !== null && _b !== void 0 ? _b : platform;
    }
    // 判断游戏 ID 与平台是否都匹配当前内容变体。
    static isVariant(gameID, platformType) {
        return this.getGameID() === gameID && this.getPlatformType() === platformType;
    }
    // 判断当前运行环境是否允许覆盖内容配置。
    static canUseLocalOverride(platform) {
        return platform === PLATFORM_TYPE.WINDOWS || platform === PLATFORM_TYPE.WEBMOBILE;
    }
    // 优先读取有效的 URL 参数，再读取浏览器存储。
    static readOverride(queryKey, storageKey, parse) {
        var _a, _b;
        if (typeof window === "undefined") {
            return null;
        }
        try {
            const query = (_a = new URLSearchParams(window.location.search).get(queryKey)) === null || _a === void 0 ? void 0 : _a.trim();
            if (query) {
                const value = parse(query);
                if (value !== null) {
                    return value;
                }
            }
        }
        catch (_c) {
            // URL 接口不可用时仍可读取浏览器存储。
        }
        try {
            const value = (_b = window.localStorage.getItem(storageKey)) === null || _b === void 0 ? void 0 : _b.trim();
            return value ? parse(value) : null;
        }
        catch (_d) {
            return null;
        }
    }
    // 将预览参数转换为正整数游戏 ID。
    static parseGameID(value) {
        const gameID = Math.floor(Number(value));
        return Number.isFinite(gameID) && gameID > 0 ? gameID : null;
    }
    // 识别平台名称、常用简称及已有的平台枚举值。
    static parsePlatformType(value) {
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
                    ? platform
                    : null;
            }
        }
    }
}
ContentVariant.m_localContentGameID = null;
ContentVariant.m_localContentPlatformType = null;
