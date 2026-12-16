var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { HttpJsonRequester } from "../net/HttpJsonRequester.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
const PORTAL_KEYS = {
    [PLATFORM_TYPE.WECHAT]: "portal_wx_url",
    [PLATFORM_TYPE.BYTEDANCE]: "portal_url",
    [PLATFORM_TYPE.KUAISHOU]: "portal_ks_url",
    [PLATFORM_TYPE.BILIBILI]: "portal_bl_url",
};
// 独立下载远程配置，不修改游戏服或平台状态。
export class ConfigService {
    // 按实际平台选择 Portal 地址，缺失的字段交给调用方按需检查。
    static loadAsync(configUrl, platform, signal) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            if (!(configUrl === null || configUrl === void 0 ? void 0 : configUrl.trim())) {
                CoreLog.warn(LogCategory.Config, `[ConfigService] ${PLATFORM_TYPE[platform]} 未配置 configUrl，请先配置远程配置地址。`);
                throw new Error("请先配置远程配置地址");
            }
            CoreLog.log(LogCategory.Config, "[ConfigService] 请求远程配置。");
            const config = yield HttpJsonRequester.requestJson(configUrl.trim(), {
                method: "GET", timeoutMs: 2000, retryCount: 5, retryIntervalMs: 1000, signal,
            });
            if (!config || typeof config !== "object" || Array.isArray(config)) {
                throw new Error("远程配置必须是 JSON 对象。");
            }
            const key = PORTAL_KEYS[platform];
            const portalUrl = key ? config[key] : undefined;
            const result = { serverUrl: (_b = (_a = config.serverUrl) === null || _a === void 0 ? void 0 : _a.trim()) !== null && _b !== void 0 ? _b : "", portalUrl: (_c = portalUrl === null || portalUrl === void 0 ? void 0 : portalUrl.trim()) !== null && _c !== void 0 ? _c : "" };
            CoreLog.log(LogCategory.Config, `[ConfigService] 配置解析成功，平台 ${PLATFORM_TYPE[platform]}。`);
            return result;
        });
    }
}
