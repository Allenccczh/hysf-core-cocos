export interface PortalLoginResult {
    readonly accountName: string;
    readonly openID: string;
}
export declare function runPortalLogin(portalUrl: string, isCanceled: () => boolean): Promise<PortalLoginResult>;
export declare class PortalLoginService {
    static loginAsync(portalUrl: string): Promise<PortalLoginResult>;
}
