import type { BaseAck } from "../net/ShortConnect.js";
export interface LoginAck extends BaseAck {
    data?: {
        id: number;
    };
}
export interface LoginResult {
    readonly accountName: string;
    readonly openID: string;
    readonly playerID: number;
}
export declare class LoginService {
    static loginAsync(portalUrl: string): Promise<LoginResult>;
    static debugLoginAsync(accountName: string): Promise<LoginResult>;
    static loginServerAsync(accountName: string, openID?: string): Promise<LoginResult>;
}
