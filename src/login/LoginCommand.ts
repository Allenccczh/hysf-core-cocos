import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { RequestController } from "../net/RequestSignal.js";
import { runServerLogin } from "./LoginService.js";
import type { LoginResult } from "./LoginService.js";

type AccountProvider = () => { accountName: string; openID?: string };

// 使用明确的账号登录游戏服，不负责平台凭证兑换和配置加载。
export class LoginCommand extends ResultLoadCommand<LoginResult> {
    private readonly m_request = new RequestController();

    // 在命令开始时读取一次账号和可选的平台身份。
    public constructor(accountName: string | AccountProvider, weight = 1, openID = "") {
        super(LogCategory.Login, "LoginCommand", "游戏服登录", weight, () => {
            const account = typeof accountName === "function" ? accountName() : { accountName, openID };
            return runServerLogin(account.accountName, account.openID, this.m_request);
        });
    }

    // 阻止已取消的登录更新共享身份和存档。
    protected override onLoadCanceled(): void {
        this.m_request.abort();
        super.onLoadCanceled();
    }

    // 预先登记权重，在执行时获取账号。
    public static createDeferred(account: AccountProvider, weight = 1): LoginCommand {
        return new LoginCommand(account, weight);
    }
}
