import type { PLATFORM_TYPE } from "../PlatformType.js";
import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { ConfigService } from "./ConfigService.js";
import type { ConfigResult } from "./ConfigService.js";

// 只下载并返回远程配置的加载步骤。
export class ConfigCommand extends ResultLoadCommand<ConfigResult> {
    // 登记本批次要加载的配置地址和渠道。
    public constructor(configUrl: string, platform: PLATFORM_TYPE, weight = 1) {
        super(LogCategory.Config, "ConfigCommand", "加载远程配置", weight, () => ConfigService.loadAsync(configUrl, platform));
    }
}
