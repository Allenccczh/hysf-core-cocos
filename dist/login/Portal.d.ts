import type { RequestSignal } from "../net/RequestSignal.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
export declare class PortalError extends Error {
    readonly code: number;
    constructor(code: number, message: string);
}
export declare class Portal {
    static loginAsync(url: string, type: PLATFORM_TYPE, portalAppID: number, code: string, signal?: RequestSignal): Promise<{
        accountName: string;
        openID: string;
    }>;
}
