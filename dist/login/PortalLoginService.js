var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppConfig } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { checkCanceled, waitFor } from "../net/RequestSignal.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { Portal } from "./Portal.js";
// 仅向平台 SDK 和 Portal 请求身份，命令取消后停止后续阶段。
export function runPortalLogin(portalUrl, isCanceled, interactive, signal) {
    return __awaiter(this, void 0, void 0, function* () {
        const platform = PlatformManager.getInstance().getPlatform();
        const type = platform.platformType;
        if (type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE) {
            throw new Error("当前平台不支持 Portal 登录。");
        }
        if (!(portalUrl === null || portalUrl === void 0 ? void 0 : portalUrl.trim()))
            throw new Error("Portal 地址不能为空。");
        const gameID = AppConfig.getGameID();
        const task = platform.login(interactive);
        const code = yield (interactive === undefined ? task : waitForCode(task, signal));
        checkCanceled(signal);
        if (isCanceled())
            throw new Error("平台登录已取消。");
        if (!(code === null || code === void 0 ? void 0 : code.trim()))
            throw new Error("SDK 未返回有效的登录凭证。");
        CoreLog.log(LogCategory.Login, `[PortalLoginService] ${PLATFORM_TYPE[type]} SDK 登录成功，开始 Portal 登录。`);
        const result = yield Portal.loginAsync(portalUrl, type, gameID, code, signal);
        checkCanceled(signal);
        if (isCanceled())
            throw new Error("平台登录已取消。");
        CoreLog.log(LogCategory.Login, "[PortalLoginService] Portal 登录成功。");
        return result;
    });
}
// 后台取码最多等待十秒，迟到的 SDK 回调不会再兑换身份。
function waitForCode(task, signal) {
    return __awaiter(this, void 0, void 0, function* () {
        let timer;
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("平台 SDK 取码超时。")), 10000);
        });
        try {
            return yield waitFor(Promise.race([task, timeout]), signal);
        }
        finally {
            clearTimeout(timer);
        }
    });
}
// 从当前小游戏 SDK 取码并向 Portal 兑换账号。
export class PortalLoginService {
    // 只获取平台身份，无需配置游戏服。
    static loginAsync(portalUrl) {
        return runPortalLogin(portalUrl, () => false);
    }
}
