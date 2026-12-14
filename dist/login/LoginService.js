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
import { requireInteger } from "../net/HttpJsonRequester.js";
import { ensureServerInitialized, requestServerSuccess } from "../net/ShortConnect.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { PortalLoginService } from "./PortalLoginService.js";
const SERVER_PLATFORMS = {
    [PLATFORM_TYPE.WINDOWS]: -1,
    [PLATFORM_TYPE.WEBMOBILE]: -1,
    [PLATFORM_TYPE.WECHAT]: 1,
    [PLATFORM_TYPE.BYTEDANCE]: 66,
    [PLATFORM_TYPE.KUAISHOU]: 88,
    [PLATFORM_TYPE.BILIBILI]: 99,
};
// 登录游戏服，并提供可选的完整登录与调试快捷入口。
export class LoginService {
    // 先兑换平台账号，再使用完整账号登录游戏服。
    static loginAsync(portalUrl) {
        return __awaiter(this, void 0, void 0, function* () {
            ensureServerInitialized();
            const account = yield PortalLoginService.loginAsync(portalUrl);
            return this.loginServerAsync(account.accountName, account.openID);
        });
    }
    // 仅允许桌面和移动浏览器使用调试快捷入口。
    static debugLoginAsync(accountName) {
        return __awaiter(this, void 0, void 0, function* () {
            const type = PlatformManager.getInstance().getPlatform().platformType;
            if (type !== PLATFORM_TYPE.WINDOWS && type !== PLATFORM_TYPE.WEBMOBILE) {
                throw new Error("当前平台不允许调试登录。");
            }
            return this.loginServerAsync(accountName);
        });
    }
    // 只用已有账号登录游戏服，按当前运行平台选择服务端编号。
    static loginServerAsync(accountName_1) {
        return __awaiter(this, arguments, void 0, function* (accountName, openID = "") {
            var _a;
            if (!(accountName === null || accountName === void 0 ? void 0 : accountName.trim()) || accountName.includes("://")) {
                throw new Error("请输入有效账号，不能使用 URL。");
            }
            const platform = SERVER_PLATFORMS[PlatformManager.getInstance().getPlatform().platformType];
            CoreLog.log(LogCategory.Login, `[LoginService] 请求游戏服登录，platform=${platform}。`);
            const { ack, text } = yield requestServerSuccess({ accountName, platform }, "/sc_login", true);
            const playerID = (_a = ack.data) === null || _a === void 0 ? void 0 : _a.id;
            if (playerID === undefined || playerID <= 0) {
                throw new Error("游戏服未返回有效的 playerID。");
            }
            requireInteger(text, "id", playerID, "data");
            CoreLog.log(LogCategory.Login, `[LoginService] 游戏服登录成功，playerID=${playerID}。`);
            return { accountName, openID, playerID };
        });
    }
}
