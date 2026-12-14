[返回包首页](<../README.md>)

# AppConfig 与 PlatformType：平台识别与应用配置

<a id="platform-type"></a>

## 平台识别与配置地址

`getRuntimePlatformType()` 依据 Cocos Creator 的 `sys.platform` 以及微信小游戏兼容宿主下的全局特征识别当前运行渠道；`initConfig(getConfigUrl)` 封装了平台识别与按平台生成配置地址的步骤。

| 识别结果（`PLATFORM_TYPE`） | 识别条件 |
| --- | --- |
| `BYTEDANCE` | `sys.platform === "BYTEDANCE_MINI_GAME"` |
| `WEBMOBILE` | `sys.platform === "MOBILE_BROWSER"` |
| `BILIBILI` | `sys.platform === "WECHAT_GAME"` 且存在 `window.bl` |
| `KUAISHOU` | `sys.platform === "WECHAT_GAME"`，无 `window.bl`，且存在全局 `KSGameGlobal` |
| `WECHAT` | `sys.platform === "WECHAT_GAME"` 且不满足上述 B 站／快手特征 |
| `WINDOWS` | 其他所有平台（包含桌面浏览器、Creator 编辑器预览等） |

识别顺序固定为 `BILIBILI` → `KUAISHOU` → `WECHAT`。`initConfig` 仅执行一次同步识别并调用传入的回调，不负责发起网络请求或下载远端 JSON。

<a id="app-config"></a>

## 应用配置管理

`AppConfig` 集中管理同一项目下的多个马甲配置（`AppConfigItem`），供 `PlatformBase` 及其渠道适配器按需读取广告位、分享素材和订阅模板，也供 `ContentVariant` 读取实际 `gameID`。

### 接入前置

1. 在发起依赖配置的广告、分享、信息流订阅或模板订阅调用之前，完成 `AppConfig.register` 和 `AppConfig.setCurrentGameID`。
2. `gameID` 必须为**正整数**（`Number.isInteger(gameID) && gameID > 0`），且同一运行会话中每个 `gameID` 只能注册一次。
3. 本模块不负责从构建配置或远端自动拉取 `AppConfigItem`，配置数据来源由接入项目自行决定。

### `AppConfigItem` 字段说明

| 分组 | 字段 | 类型 | 用途 |
| --- | --- | --- | --- |
| 基础信息 | `gameID` | `number` | 必填，正整数游戏标识，用于注册与选用 |
| 基础信息 | `name` | `string` | 必填，面向玩家展示的游戏名称 |
| 基础信息 | `configUrl` | `string?` | 当前 Game ID 的完整远程配置地址。省略或留空不影响平台初始化 |
| 基础信息 | `titleNode` / `softInfo` / `sideBarIcon` | `string?` | 业务可选展示字段（标题节点、软著文本、侧边栏图标帧名） |
| 微信配置 | `wxappid` | `string?` | 微信小游戏 AppID |
| 微信配置 | `wechatAdID` / `wechatIAdID` | `string?` | 微信激励视频／插屏广告位 ID |
| 微信配置 | `shareIds` / `shareUrl` | `string[]?` | 微信分享图片 ID 与 URL 列表，按同一下标配对随机选取 |
| 微信配置 | `tmplIds` | `string[]?` | 微信订阅消息模板 ID 列表 |
| 抖音配置 | `byteAdID` / `byteIAdID` | `string?` | 抖音激励视频／插屏广告位 ID |
| 抖音配置 | `dyShareIds` | `string[]?` | 抖音分享模板 ID 列表（快手分享也复用此字段） |
| 抖音配置 | `dytmplIds` | `string[]?` | 抖音订阅消息模板 ID 列表 |
| 抖音配置 | `contentId` | `string[]?` | 抖音信息流订阅的内容 ID 列表 |
| 快手配置 | `ksAdID` / `ksIAdID` | `string?` | 快手激励视频／插屏广告位 ID（推荐） |
| 快手兼容 | `KsAdID` / `KsIAdID` | `string?` | **已废弃（`@deprecated`）**，仅兼容旧配置，优先读取 `ksAdID`／`ksIAdID` |
| 哔哩哔哩配置 | `blAdID` / `blIAdID` | `string?` | B 站激励视频广告位 ID；`blIAdID` 已预留，但当前 B 站适配器未启用插屏 |
| 归因扩展 | `tencentActionID` / `tencentSecretKey` | `number?` / `string?` | 供接入项目初始化腾讯广告小游戏 SDK 时读取 |

## 最小使用示例

```typescript
import { AppConfig, initConfig, PLATFORM_TYPE } from "@hysf/core-cocos";
import type { AppConfigItem } from "@hysf/core-cocos";

const app: AppConfigItem = {
    gameID: 1001,
    name: "示例游戏",
    wechatAdID: "wx-reward-unit",
    byteAdID: "tt-reward-unit",
    ksAdID: "ks-reward-unit",
    blAdID: "bl-reward-unit",
};

AppConfig.register(app);
AppConfig.setCurrentGameID(app.gameID);

const { platform, configUrl } = initConfig((currentPlatform) => {
    return `https://example.com/config/${PLATFORM_TYPE[currentPlatform]}.json`;
});
```

## 公共 API 速查

| 入口 | 用途 |
| --- | --- |
| `PLATFORM_TYPE` | 渠道枚举：`WINDOWS`、`WEBMOBILE`、`BYTEDANCE`、`WECHAT`、`BILIBILI`、`KUAISHOU` |
| `getRuntimePlatformType()` | 返回当前运行环境的 `PLATFORM_TYPE` |
| `initConfig(getConfigUrl)` | 识别当前平台并调用回调，返回 `{ platform, configUrl }` |
| `AppConfig.register(item)` | 注册马甲配置；`gameID` 非正整数或重复注册时抛错 |
| `AppConfig.setCurrentGameID(gameID)` | 选用已注册的马甲配置；重复传入当前已选 ID 时幂等返回，未注册时抛错 |
| `AppConfig.getGameID()` | 返回当前马甲的 `gameID`；未选用时抛错 |
| `AppConfig.getAppConfig()` | 返回当前选用的 `AppConfigItem`；未选用时抛错 |

类型与实现见包内编译产物 `dist/AppConfig.d.ts` 与 `dist/PlatformType.d.ts`。

## 生命周期、失败与排错

- **不要在每次场景重新加载时重复注册同一 `gameID`**：`AppConfig` 是模块级静态状态，重复调用 `AppConfig.register` 注册相同 ID 会抛出 `AppConfig already registered for gameID ...`。
- **`gameID` 非正整数报错**：`0`、负数、小数或 `NaN` 都会被 `register` 拒绝。
- **未选定配置时广告与分享静默失败**：`PlatformBase` 内部读取配置时允许在未选定 `AppConfig` 的情况下先使用基础能力，但调用广告时因取不到广告位 ID 会记录警告并返回 `false`。看到“未配置当前平台的激励/插屏广告位 ID”警告时，优先检查是否已调用 `AppConfig.setCurrentGameID()` 及对应渠道字段名是否填写正确。
- **快手字段大小写**：新配置统一填写 `ksAdID` 与 `ksIAdID`；仅当新字段未设置时才会回退读取已废弃的 `KsAdID`／`KsIAdID`。

## 关联文档

- [快速开始](<QuickStart.md>)：完整启动引导脚本模板。
- [Platform SDK](<Platform.md>)：平台初始化、渠道能力矩阵、广告与侧边栏使用说明。
- [ContentVariant](<ContentVariant.md>)：桌面与移动浏览器预览不同 `gameID` 和渠道内容。
