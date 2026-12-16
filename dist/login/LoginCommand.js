import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { RequestController } from "../net/RequestSignal.js";
import { runServerLogin } from "./LoginService.js";
// 使用明确的账号登录游戏服，不负责平台凭证兑换和配置加载。
export class LoginCommand extends ResultLoadCommand {
    // 在命令开始时读取一次账号和可选的平台身份。
    constructor(accountName, weight = 1, openID = "") {
        super(LogCategory.Login, "LoginCommand", "游戏服登录", weight, () => {
            const account = typeof accountName === "function" ? accountName() : { accountName, openID };
            return runServerLogin(account.accountName, account.openID, this.m_request);
        });
        this.m_request = new RequestController();
    }
    // 阻止已取消的登录更新共享身份和存档。
    onLoadCanceled() {
        this.m_request.abort();
        super.onLoadCanceled();
    }
    // 预先登记权重，在执行时获取账号。
    static createDeferred(account, weight = 1) {
        return new LoginCommand(account, weight);
    }
}
