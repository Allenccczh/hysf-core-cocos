import { PLATFORM_TYPE } from "../PlatformType.js";
export declare class PortalError extends Error {
    readonly code: number;
    constructor(code: number, message: string);
}
export declare class Portal {
    static loginAsync(url: string, type: PLATFORM_TYPE, portalAppID: number, code: string): Promise<{
        accountName: string;
        openID: string;
    }>;
}
