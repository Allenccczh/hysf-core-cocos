import { log } from "cc";
import { AppConfig, CoreLog, LogConfig, PLATFORM_TYPE, PlatformManager, SdkEvent } from "@hysf/core-cocos";
import type { PlatformBase, PlatformEventHandler } from "@hysf/core-cocos";
import { APP_CONFIGS, CURRENT_GAME_ID } from "./QuickStartAppConfigs";

export interface PlatformBootstrapOptions {
    /** 本次启动选用的 Game ID，默认读取 QuickStartAppConfigs.CURRENT_GAME_ID。 */
    gameID?: number;
    /** 接收平台适配器转发的原生事件回调。 */
    onEvent?: PlatformEventHandler;
    /** 按实际运行渠道生成远端配置地址。 */
    getConfigUrl?: (platform: PLATFORM_TYPE) => string;
}

export interface PlatformBootstrapResult {
    readonly platform: PlatformBase;
    readonly platformType: PLATFORM_TYPE;
    readonly configUrl: string;
}

let m_configsRegistered = false;

// 默认按平台枚举名拼接远端配置地址示例。
function defaultConfigUrl(platform: PLATFORM_TYPE): string {
    return `https://example.com/config/${PLATFORM_TYPE[platform]}.json`;
}

// 在游戏启动入口调用一次，完成日志配置、应用配置注册、马甲选用与平台适配器初始化。
export function bootstrapPlatform(options: PlatformBootstrapOptions = {}): PlatformBootstrapResult {
    if (!m_configsRegistered) {
        CoreLog.configure(LogConfig.createDefault());
        for (const item of APP_CONFIGS) {
            AppConfig.register(item);
        }
        m_configsRegistered = true;
    }

    const gameID = options.gameID ?? CURRENT_GAME_ID;
    AppConfig.setCurrentGameID(gameID);

    const manager = PlatformManager.getInstance();
    const { platform: platformType, configUrl } = manager.init({
        getConfigUrl: options.getConfigUrl ?? defaultConfigUrl,
        onEvent: (event, payload) => {
            if (event === SdkEvent.CHECK_SCENE) {
                log("[PlatformBootstrap] 收到原生切回前台通知", payload);
            }
            options.onEvent?.(event, payload);
        },
    });

    // 尽早调用 getPlatform() 以读取冷启动参数并注册原生 onShow 监听。
    const platform = manager.getPlatform();
    return { platform, platformType, configUrl };
}
