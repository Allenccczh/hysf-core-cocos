import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { requireInteger } from "../net/HttpJsonRequester.js";
import { ensureServerInitialized, requestServerSuccess } from "../net/ShortConnect.js";
import type { BaseAck } from "../net/ShortConnect.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { PortalLoginService } from "./PortalLoginService.js";

export interface LoginAck extends BaseAck {
    data?: { id: number };
}

export interface LoginResult {
    readonly accountName: string;
    readonly openID: string;
    readonly playerID: number;
}

const SERVER_PLATFORMS: Record<PLATFORM_TYPE, number> = {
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
    public static async loginAsync(portalUrl: string): Promise<LoginResult> {
        ensureServerInitialized();
        const account = await PortalLoginService.loginAsync(portalUrl);
        return this.loginServerAsync(account.accountName, account.openID);
    }

    // 仅允许桌面和移动浏览器使用调试快捷入口。
    public static async debugLoginAsync(accountName: string): Promise<LoginResult> {
        const type = PlatformManager.getInstance().getPlatform().platformType;
        if (type !== PLATFORM_TYPE.WINDOWS && type !== PLATFORM_TYPE.WEBMOBILE) {
            throw new Error("当前平台不允许调试登录。");
        }
        return this.loginServerAsync(accountName);
    }

    // 只用已有账号登录游戏服，按当前运行平台选择服务端编号。
    public static async loginServerAsync(accountName: string, openID = ""): Promise<LoginResult> {
        if (!accountName?.trim() || accountName.includes("://")) {
            throw new Error("请输入有效账号，不能使用 URL。");
        }
        const platform = SERVER_PLATFORMS[PlatformManager.getInstance().getPlatform().platformType];
        CoreLog.log(LogCategory.Login, `[LoginService] 请求游戏服登录，platform=${platform}。`);
        const { ack, text } = await requestServerSuccess<LoginAck>({ accountName, platform }, "/sc_login", true);
        const playerID = ack.data?.id;
        if (playerID === undefined || playerID <= 0) {
            throw new Error("游戏服未返回有效的 playerID。");
        }
        requireInteger(text, "id", playerID, "data");
        CoreLog.log(LogCategory.Login, `[LoginService] 游戏服登录成功，playerID=${playerID}。`);
        return { accountName, openID, playerID };
    }
}
