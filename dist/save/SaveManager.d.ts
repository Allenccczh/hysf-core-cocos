import type { LoginResult } from "../login/LoginService.js";
import type { RequestSignal } from "../net/RequestSignal.js";
export declare let currentLogin: LoginResult | null;
export declare function applyLogin(login: LoginResult, lifetime?: RequestSignal): void;
export declare class SaveManager {
    static get isCloudSaveEnabled(): boolean;
    static setCloudSaveEnabled(enabled: boolean): void;
}
export declare function resetSaveForTests(): void;
