import { AppConfig } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { Portal } from "./Portal.js";

export interface PortalLoginResult {
    readonly accountName: string;
    readonly openID: string;
}

// 仅向平台 SDK 和 Portal 请求身份，命令取消后停止后续阶段。
export async function runPortalLogin(portalUrl: string, isCanceled: () => boolean): Promise<PortalLoginResult> {
    const platform = PlatformManager.getInstance().getPlatform();
    const type = platform.platformType;
    if (type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE) {
        throw new Error("当前平台不支持 Portal 登录。");
    }
    if (!portalUrl?.trim()) throw new Error("Portal 地址不能为空。");
    const gameID = AppConfig.getGameID();
    const code = await platform.login();
    if (isCanceled()) throw new Error("平台登录已取消。");
    if (!code?.trim()) throw new Error("SDK 未返回有效的登录凭证。");
    CoreLog.log(LogCategory.Login, `[PortalLoginService] ${PLATFORM_TYPE[type]} SDK 登录成功，开始 Portal 登录。`);
    const result = await Portal.loginAsync(portalUrl, type, gameID, code);
    if (isCanceled()) throw new Error("平台登录已取消。");
    CoreLog.log(LogCategory.Login, "[PortalLoginService] Portal 登录成功。");
    return result;
}

// 从当前小游戏 SDK 取码并向 Portal 兑换账号。
export class PortalLoginService {
    // 只获取平台身份，无需配置游戏服。
    public static loginAsync(portalUrl: string): Promise<PortalLoginResult> {
        return runPortalLogin(portalUrl, () => false);
    }
}
