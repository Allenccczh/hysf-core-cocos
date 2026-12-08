import { PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformInfoWindows } from "./PlatformWindows.js";

// 提供移动 Web 环境的浏览器适配。
export class PlatformInfoWeb extends PlatformInfoWindows {
    // 创建移动 Web 平台实例。
    public constructor() {
        super(PLATFORM_TYPE.WEBMOBILE);
    }
}
