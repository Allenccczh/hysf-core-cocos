import type { RequestSignal } from "../net/RequestSignal.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
export interface ConfigResult {
    readonly serverUrl: string;
    readonly portalUrl: string;
}
export declare class ConfigService {
    static loadAsync(configUrl: string, platform: PLATFORM_TYPE, signal?: RequestSignal): Promise<ConfigResult>;
}
