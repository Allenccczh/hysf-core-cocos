import { PLATFORM_TYPE } from "../PlatformType.js";
export interface ConfigResult {
    readonly serverUrl: string;
    readonly portalUrl: string;
}
export declare class ConfigService {
    static loadAsync(configUrl: string, platform: PLATFORM_TYPE): Promise<ConfigResult>;
}
