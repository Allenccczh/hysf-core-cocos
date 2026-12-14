import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { runPortalLogin } from "./PortalLoginService.js";
import type { PortalLoginResult } from "./PortalLoginService.js";

// 取得平台凭证并兑换账号，成功后只公开 Portal 结果。
export class PortalLoginCommand extends ResultLoadCommand<PortalLoginResult> {
    // 在命令开始时读取一次 Portal 地址。
    public constructor(portalUrl: string | (() => string), weight = 1) {
        super(LogCategory.Login, "PortalLoginCommand", "平台登录", weight, isCanceled =>
            runPortalLogin(typeof portalUrl === "function" ? portalUrl() : portalUrl, isCanceled));
    }

    // 预先登记权重，在执行时获取 Portal 地址。
    public static createDeferred(portalUrl: () => string, weight = 1): PortalLoginCommand {
        return new PortalLoginCommand(portalUrl, weight);
    }
}
