# Config、PortalLogin 与 Login

平台初始化不会下载配置，也不会自动登录。业务可以只使用其中任意一步，或全部跳过。引擎的测试按钮在每次点击时重新创建批次。

| 任务 | 独立异步入口 | 对应命令 | 必要条件 |
|---|---|---|---|
| 取得服务地址 | `ConfigService.loadAsync(configUrl, type)` | `ConfigCommand` | 提供配置 URL 和平台枚举，无需初始化 SDK |
| 取得账号与 openID | `PortalLoginService.loginAsync(portalUrl)` | `PortalLoginCommand` | 选择 Game ID 并初始化真实小游戏 SDK，无需游戏服 |
| 用已有账号登录 | `LoginService.loginServerAsync(accountName, openID)` | `LoginCommand` | 已初始化平台并调用 `ShortConnect.initialize(serverUrl)`，openID 可省略 |

**迁移旧调用**　原来的 `new LoginCommand(portalUrl)` 需改成两个命令，或在初始化游戏服后使用保留的 `LoginService.loginAsync(portalUrl)`。新的 `LoginCommand` 第一项必须是账号，拒绝空白和含 `://` 的地址。原来的调试构造方式改为 `new LoginCommand("tester")`。快捷入口 `LoginService.debugLoginAsync("tester")` 仍限 Windows、编辑器和普通 Web。

## 远程配置

```json
{
  "serverUrl": "https://game.example.com",
  "portal_wx_url": "https://portal.example.com/wechat",
  "portal_url": "https://portal.example.com/douyin",
  "portal_ks_url": "https://portal.example.com/ks",
  "portal_bl_url": "https://portal.example.com/bilibili"
}
```

配置使用 GET，单次超时 2 秒，额外重试 5 次，非超时失败重试间隔 1 秒。返回只读的 `serverUrl` 和 `portalUrl`，不修改 ShortConnect。业务按需检查所需字段，缺失地址不回退到其他渠道或上次结果。

| 实际渠道 | Portal 字段 | 游戏服 platform |
|---|---|---:|
| Windows / Web | 无，返回空字符串 | -1 |
| 微信 | portal_wx_url | 1 |
| 抖音 | portal_url | 66 |
| 快手（仅 Cocos） | portal_ks_url | 88 |
| 哔哩哔哩（仅 Cocos） | portal_bl_url | 99 |

小游戏用 SDK 临时 code 和当前 `portalAppID` 兑换身份，微信附加 `chid = 1` 和 `subchid = ""`。Portal 返回 `username`，保存完整账号并从第三段提取 `openID`。游戏服只接收 `{ accountName, platform }`，请求路径为 `/sc_login`。两步都要求整数 `code == 0`。最终 `LoginResult` 包含账号、传入的 openID（默认空）和来自 `data.id` 的正整数 playerID。

## Cocos 示例

在 [Platform](Platform.md) 初始化后使用实际平台枚举。以下两种方式任选一种。`configUrl` 取自 [Quick Start](QuickStart.md) 的 `bootstrapPlatform()` 返回值，默认读取当前 Game ID 的 `AppConfigItem.configUrl`。显式传入的 `getConfigUrl` 回调优先。

```typescript
import { ConfigService, LoginService, PLATFORM_TYPE, ShortConnect } from "@hysf/core-cocos";

const type = platform.platformType;
const config = await ConfigService.loadAsync(configUrl, type);
ShortConnect.initialize(config.serverUrl);
const result = type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE
    ? await LoginService.debugLoginAsync("tester")
    : await LoginService.loginAsync(config.portalUrl);
```

组合命令时使用 [LoadPipeline](Load.md) 指定依赖。下面的小游戏示例假设配置包含两个有效地址。

```typescript
import { ConfigCommand, LoadPipeline, LoginCommand, PortalLoginCommand, ShortConnect } from "@hysf/core-cocos";

const config = new ConfigCommand(configUrl, platform.platformType);
const portal = PortalLoginCommand.createDeferred(() => config.result!.portalUrl);
const login = LoginCommand.createDeferred(() => {
    ShortConnect.initialize(config.result!.serverUrl);
    return portal.result!;
});
const { tracker, accepted } = LoadPipeline.enqueue([
    { id: "config", command: config },
    { id: "portal", command: portal, dependsOn: ["config"] },
    { id: "login", command: login, dependsOn: ["portal"] },
]);
```

确认 `accepted` 后由已启动的 ModuleManager 逐帧驱动。仅在 `tracker.isSucceeded` 后读取 `login.result`。失败读取 `tracker.firstFailure`。Portal 和游戏服分别保留 `PortalError`、`ShortConnectError` 的 `code` 和 `message`。浏览器默认测试账号为 `TESTCORE_COCOS`。

每条命令默认权重为 1。延迟函数在本步骤开始时求值一次，失败或取消后不再启动下一步，已发送的请求可能完成，迟到结果不会发布。测试工程在 `QuickStartAppConfigs.ts` 集中设置 `CONFIG_URL`，未配置时测试按钮提示“请先配置远程配置地址”。小游戏需为配置、Portal 和游戏服设置合法请求域名。日志分类分别为 Config、Login、Net，详见[短连接协议](Net.md)。
