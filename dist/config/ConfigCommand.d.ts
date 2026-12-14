import type { PLATFORM_TYPE } from "../PlatformType.js";
import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import type { ConfigResult } from "./ConfigService.js";
export declare class ConfigCommand extends ResultLoadCommand<ConfigResult> {
    constructor(configUrl: string, platform: PLATFORM_TYPE, weight?: number);
}
