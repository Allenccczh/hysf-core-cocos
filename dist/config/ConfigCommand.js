import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import { LogCategory } from "../log/LogCategory.js";
import { ConfigService } from "./ConfigService.js";
// 只下载并返回远程配置的加载步骤。
export class ConfigCommand extends ResultLoadCommand {
    // 登记本批次要加载的配置地址和渠道。
    constructor(configUrl, platform, weight = 1) {
        super(LogCategory.Config, "ConfigCommand", "加载远程配置", weight, () => ConfigService.loadAsync(configUrl, platform));
    }
}
