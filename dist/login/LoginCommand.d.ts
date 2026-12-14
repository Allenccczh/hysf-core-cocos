import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import type { LoginResult } from "./LoginService.js";
type AccountProvider = () => {
    accountName: string;
    openID?: string;
};
export declare class LoginCommand extends ResultLoadCommand<LoginResult> {
    constructor(accountName: string | AccountProvider, weight?: number, openID?: string);
    static createDeferred(account: AccountProvider, weight?: number): LoginCommand;
}
export {};
