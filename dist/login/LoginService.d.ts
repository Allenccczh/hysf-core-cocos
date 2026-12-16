import type { RequestSignal } from "../net/RequestSignal.js";
import type { BaseAck } from "../net/ShortConnect.js";
import type { LoginSave } from "./LoginSave.js";
export interface LoginAck extends BaseAck {
    data?: {
        id: number;
        isNew?: boolean;
        stage?: number;
        recordList?: Record<string, Record<string, {
            value: number;
            deadline: number;
        }>>;
    };
}
export interface LoginResult extends LoginSave {
    readonly accountName: string;
    readonly openID: string;
    readonly playerID: number;
}
export interface BackgroundLoginOptions {
    readonly debugAccount?: string;
    readonly serverUrl?: string;
    readonly portalUrl?: string;
    readonly interactiveFirstAttempt?: boolean;
    readonly retryIntervalSeconds?: number;
    readonly signal?: RequestSignal;
}
export declare function runServerLogin(accountName: string, openID?: string, signal?: RequestSignal): Promise<LoginResult>;
export declare class LoginService {
    static get currentLogin(): LoginResult | null;
    static get isLoggedIn(): boolean;
    static get isLoggingIn(): boolean;
    static startBackgroundLoginAsync(options?: BackgroundLoginOptions): Promise<LoginResult>;
    static loginAsync(portalUrl: string): Promise<LoginResult>;
    static debugLoginAsync(accountName: string): Promise<LoginResult>;
    static loginServerAsync(accountName: string, openID?: string): Promise<LoginResult>;
}
