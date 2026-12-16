import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import type { LoginResult } from "./LoginService.js";
type AccountProvider = () => {
    accountName: string;
    openID?: string;
};
export declare class LoginCommand extends ResultLoadCommand<LoginResult> {
    private readonly m_request;
    constructor(accountName: string | AccountProvider, weight?: number, openID?: string);
    protected onLoadCanceled(): void;
    static createDeferred(account: AccountProvider, weight?: number): LoginCommand;
}
export {};
