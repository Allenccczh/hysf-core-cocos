[返回包首页](<../README.md>)

# Quick Start：最小业务接入指南

本文提供将 `@hysf/core-cocos` 接入 Cocos Creator 3.8.8 业务项目的标准步骤与双文件启动模板（`QuickStartAppConfigs.ts` + `PlatformBootstrap.ts`）。仓库内置验证工程 `examples/platform-sdk-test` 亦按此结构搭建，维护说明见[开发、验证与发布](<Development.md>)。

## 接入步骤

1. 在业务项目根目录安装固定版本标签：

   ```powershell
   npm install "git+https://github.com/Allenccczh/hysf-core-cocos.git#v0.4.0"
   ```

2. 创建 `QuickStartAppConfigs.ts`，集中定义项目的全部马甲 `AppConfigItem`（填写 `gameID` 与对应渠道广告位、分享和订阅参数）以及本次出包选用的 `CURRENT_GAME_ID`。
3. 创建 `PlatformBootstrap.ts`，封装一次性的 `AppConfig.register`、`AppConfig.setCurrentGameID`、`PlatformManager.getInstance().init(...)` 与 `getPlatform()`（尽早完成冷启动参数采集与原生 `onShow` 回调绑定）。
4. 在业务启动组件（如首场景 `onLoad`）调用 `bootstrapPlatform()`，随后通过返回的 `platform`（或 `PlatformManager.getInstance().getPlatform()`）调用登录、广告、分享与侧边栏等能力。
5. 先在桌面浏览器预览验证流程（激励广告与分享返回模拟 `true`，其余原生小游戏能力按不支持处理并输出日志），再通过 Creator 构建到目标小游戏渠道进行真机验证。

## 1. 马甲配置模板（`QuickStartAppConfigs.ts`）

```typescript
import type { AppConfigItem } from "@hysf/core-cocos";

export const MAIN_GAME_ID = 1001;
export const VARIANT_GAME_ID = 1002;
const CONFIG_URL = ""; // 按需填写主包和马甲共用的完整配置地址。

/** 本次出包或预览选用的当前 Game ID。切换马甲出包时修改此值。 */
export const CURRENT_GAME_ID = MAIN_GAME_ID;

export const APP_CONFIGS: readonly AppConfigItem[] = [
    {
        gameID: MAIN_GAME_ID,
        configUrl: CONFIG_URL,
        name: "主包示例",
        wechatAdID: "替换为微信激励广告位",
        wechatIAdID: "替换为微信插屏广告位",
        byteAdID: "替换为抖音激励广告位",
        byteIAdID: "替换为抖音插屏广告位",
        ksAdID: "替换为快手激励广告位",
        ksIAdID: "替换为快手插屏广告位",
        blAdID: "替换为哔哩哔哩激励广告位",
        // 按需补充渠道分享与订阅模板：
        // shareIds: [""],
        // shareUrl: [""],
        // dyShareIds: [""],
        // tmplIds: [""],
        // dytmplIds: [""],
        // contentId: [""],
    },
    {
        gameID: VARIANT_GAME_ID,
        configUrl: CONFIG_URL,
        name: "马甲包示例",
        wechatAdID: "替换为马甲微信激励广告位",
        byteAdID: "替换为马甲抖音激励广告位",
    },
];
```

## 2. 启动引导模板（`PlatformBootstrap.ts`）

```typescript
import { log } from "cc";
import { AppConfig, CoreLog, LogConfig, PLATFORM_TYPE, PlatformManager, SdkEvent } from "@hysf/core-cocos";
import type { PlatformBase, PlatformEventHandler } from "@hysf/core-cocos";
import { APP_CONFIGS, CURRENT_GAME_ID } from "./QuickStartAppConfigs";

export interface PlatformBootstrapOptions {
    gameID?: number;
    onEvent?: PlatformEventHandler;
    getConfigUrl?: (platform: PLATFORM_TYPE) => string;
}

export interface PlatformBootstrapResult {
    readonly platform: PlatformBase;
    readonly platformType: PLATFORM_TYPE;
    readonly configUrl: string;
}

let m_configsRegistered = false;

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
        getConfigUrl: options.getConfigUrl ?? (() => AppConfig.getAppConfig().configUrl ?? ""),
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
```

## 3. 在业务脚本中调用

```typescript
import { error, log } from "cc";
import type { PlatformBase, PlatformShowInfo } from "@hysf/core-cocos";
import { bootstrapPlatform } from "./PlatformBootstrap";

// 启动初始化
const { platform } = bootstrapPlatform();

// 登录与激励广告
export async function loginAndPlayReward(sdk: PlatformBase): Promise<void> {
    if (sdk.autoLogin()) {
        try {
            const code = await sdk.login();
            log("[Game] 已取得登录码（请交给服务端换取会话）", Boolean(code));
        } catch (cause) {
            error("[Game] 原生登录失败", cause);
        }
    }

    const completed = await new Promise<boolean>((resolve) => sdk.showRewardAd(resolve));
    if (completed) {
        log("[Game] 激励广告完整观看，可发放奖励");
    }
}

// 订阅切回前台刷新侧边栏复访按钮状态
export async function setupSidebarEntry(
    sdk: PlatformBase,
    onSidebarStateChanged: (fromSidebar: boolean) => void,
): Promise<() => void> {
    const available = await sdk.checkSidebarAvailableAsync();
    if (!available) {
        return () => {};
    }

    onSidebarStateChanged(sdk.isFromSidebar());
    return sdk.addShowListener((info: PlatformShowInfo) => {
        onSidebarStateChanged(info.isFromSidebar);
    });
}
```

## 关联文档

- [应用配置与平台识别](<AppConfig.md>)：查看 `AppConfigItem` 全部字段与平台识别规则。
- [平台接入与能力矩阵](<Platform.md>)：查看 6 个运行目标的完整支持情况、广告互斥与侧边栏规则。
- [内容变体预览](<ContentVariant.md>)：在浏览器预览时切换不同马甲和渠道内容。
