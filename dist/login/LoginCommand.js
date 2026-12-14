import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { LoginService } from "./LoginService.js";
// 使用明确的账号登录游戏服，不负责平台凭证兑换和配置加载。
export class LoginCommand extends ResultLoadCommand {
    // 在命令开始时读取一次账号和可选的平台身份。
    constructor(accountName, weight = 1, openID = "") {
        super(LogCategory.Login, "LoginCommand", "游戏服登录", weight, () => {
            const account = typeof accountName === "function" ? accountName() : { accountName, openID };
            return LoginService.loginServerAsync(account.accountName, account.openID);
        });
    }
    // 预先登记权重，在执行时获取账号。
    static createDeferred(account, weight = 1) {
        return new LoginCommand(account, weight);
    }
}
