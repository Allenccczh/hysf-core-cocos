import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { runPortalLogin } from "./PortalLoginService.js";
// 取得平台凭证并兑换账号，成功后只公开 Portal 结果。
export class PortalLoginCommand extends ResultLoadCommand {
    // 在命令开始时读取一次 Portal 地址。
    constructor(portalUrl, weight = 1) {
        super(LogCategory.Login, "PortalLoginCommand", "平台登录", weight, isCanceled => runPortalLogin(typeof portalUrl === "function" ? portalUrl() : portalUrl, isCanceled));
    }
    // 预先登记权重，在执行时获取 Portal 地址。
    static createDeferred(portalUrl, weight = 1) {
        return new PortalLoginCommand(portalUrl, weight);
    }
}
