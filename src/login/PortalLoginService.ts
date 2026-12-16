import { AppConfig } from "../AppConfig.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { checkCanceled, waitFor } from "../net/RequestSignal.js";
import type { RequestSignal } from "../net/RequestSignal.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { Portal } from "./Portal.js";

export interface PortalLoginResult {
    readonly accountName: string;
    readonly openID: string;
}

// 仅向平台 SDK 和 Portal 请求身份，命令取消后停止后续阶段。
export async function runPortalLogin(
    portalUrl: string, isCanceled: () => boolean, interactive?: boolean, signal?: RequestSignal,
): Promise<PortalLoginResult> {
    const platform = PlatformManager.getInstance().getPlatform();
    const type = platform.platformType;
    if (type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE) {
        throw new Error("当前平台不支持 Portal 登录。");
    }
    if (!portalUrl?.trim()) throw new Error("Portal 地址不能为空。");
    const gameID = AppConfig.getGameID();
    const task = platform.login(interactive);
    const code = await (interactive === undefined ? task : waitForCode(task, signal));
    checkCanceled(signal);
    if (isCanceled()) throw new Error("平台登录已取消。");
    if (!code?.trim()) throw new Error("SDK 未返回有效的登录凭证。");
    CoreLog.log(LogCategory.Login, `[PortalLoginService] ${PLATFORM_TYPE[type]} SDK 登录成功，开始 Portal 登录。`);
    const result = await Portal.loginAsync(portalUrl, type, gameID, code, signal);
    checkCanceled(signal);
    if (isCanceled()) throw new Error("平台登录已取消。");
    CoreLog.log(LogCategory.Login, "[PortalLoginService] Portal 登录成功。");
    return result;
}

// 后台取码最多等待十秒，迟到的 SDK 回调不会再兑换身份。
async function waitForCode(task: Promise<string>, signal?: RequestSignal): Promise<string> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("平台 SDK 取码超时。")), 10000);
    });
    try {
        return await waitFor(Promise.race([task, timeout]), signal);
    } finally {
        clearTimeout(timer!);
    }
}

// 从当前小游戏 SDK 取码并向 Portal 兑换账号。
export class PortalLoginService {
    // 只获取平台身份，无需配置游戏服。
    public static loginAsync(portalUrl: string): Promise<PortalLoginResult> {
        return runPortalLogin(portalUrl, () => false);
    }
}
