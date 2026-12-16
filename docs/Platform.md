[返回包首页](<../README.md>)

# Platform SDK：平台登录、广告、分享与侧边栏入口

<a id="support"></a>

## 作用与边界

Platform 模块统一封装微信小游戏、抖音小游戏、快手小游戏、哔哩哔哩小游戏，以及桌面浏览器（`WINDOWS`）和移动浏览器（`WEBMOBILE`）的平台原生能力，并转发渠道生命周期与交互通知。

本模块**不**实现游戏账号服务端，不负责把平台临时登录码兑换为业务会话，不提供支付能力，也不负责初始化随包安装的 `@dn-sdk/minigame`。业务代码应优先通过 `PlatformManager.getInstance().getPlatform()` 获取 `PlatformBase` 通用接口。

### 渠道能力支持矩阵

| 运行目标 | `login()` | `showRewardAd()` | `showInterstitialAd()` | `shareApp()` | 侧边栏入口（`checkScene` / `checkSidebarAvailableAsync` / `navigateToSidebarAsync` / `isFromSidebar`） | 桌面快捷入口判定（`checkDesktop`） |
| --- | --- | --- | --- | --- | --- | --- |
| `WINDOWS`（桌面／编辑器预览） | 不支持，Promise reject | **模拟成功，返回 `true`** | 不支持，返回 `false` | **模拟成功，返回 `true`** | 不支持，均返回 `false` | 返回 `false` |
| `WEBMOBILE`（移动浏览器） | 不支持，Promise reject | **模拟成功，返回 `true`** | 不支持，返回 `false` | **模拟成功，返回 `true`** | 不支持，均返回 `false` | 返回 `false` |
| `WECHAT`（微信小游戏） | 返回微信临时登录码 | 完整观看为 `true`，提前关闭或失败为 `false` | **当前实现已禁用，返回 `false`** | 按回前台间隔 ≥ 4s 估算 `true` | 不支持，均返回 `false` | `enterScene === "1023"` |
| `BYTEDANCE`（抖音小游戏） | 返回抖音临时登录码 | 完整观看为 `true`，提前关闭或失败为 `false` | 展示成功回调 `true`，否则 `false` | 走 `dyShareIds` 模板邀请 | 支持：`tt.checkScene` / `tt.navigateToScene`；匹配 4 个场景码或 `homepage` + `sidebar_card` | `enterScene` 为 `021020` / `101020` |
| `KUAISHOU`（快手小游戏） | 返回快手登录码（`force: true`） | 完整观看为 `true`，提前关闭或失败为 `false` | 展示成功回调 `true`，否则 `false` | 走 `dyShareIds` 模板邀请 | 支持：`ks.checkSliderBarIsAvailable` / `ks.navigateToScene`；`enterScene === "011023"` | `from` 或 `scene` 为 `retention_desk_ios` / `retention_apk` / `shortcut_app` |
| `BILIBILI`（哔哩哔哩小游戏） | 返回 B 站临时登录码 | 完整观看为 `true`，提前关闭或失败为 `false` | **当前未启用，返回 `false`** | 原生 `shareAppMessage` | `bl.checkScene` / `bl.navigateToScene`；`enterScene === "021036"`（兼容 `query.scene`） | `enterScene === "10002"` |

> [!NOTE]
> 微信插屏禁用是当前实现限制（与 Unity 版一致），不会因填写 `wechatIAdID` 自动开启；哔哩哔哩适配器当前同样不提供插屏。其余支持插屏的渠道，`showInterstitialAd` 回调的布尔值对应原生 `ad.show()`（必要时自动 `load()` 后重试）是否展示成功，不等待用户手动关闭插屏。

## 接入前置

1. 先按 [AppConfig 手册](<AppConfig.md>) 完成配置注册与 `AppConfig.setCurrentGameID(gameID)`，填写目标渠道广告位与分享参数。
2. 在游戏启动阶段调用 `PlatformManager.getInstance().init({ getConfigUrl, onEvent })`，并**立即调用一次 `getPlatform()`** 完成冷启动参数读取与原生 `onShow` 回调注册。
3. 小游戏渠道对应的全局原生对象（`wx`、`tt`、`ks`、`bl`）由渠道运行环境注入；在桌面浏览器或编辑器中预览时，系统会自动选用 `PlatformInfoWindows` 模拟实现。

## 最小使用示例

### 初始化、登录与广告

```typescript
import { AppConfig, PLATFORM_TYPE, PlatformManager, SdkEvent } from "@hysf/core-cocos";

AppConfig.register({
    gameID: 1001,
    name: "示例游戏",
    wechatAdID: "wx-reward",
    byteAdID: "tt-reward",
    byteIAdID: "tt-interstitial",
});
AppConfig.setCurrentGameID(1001);

const manager = PlatformManager.getInstance();
const { configUrl } = manager.init({
    getConfigUrl: (platform) => `https://example.com/config/${PLATFORM_TYPE[platform]}.json`,
    onEvent: (event, payload) => {
        if (event === SdkEvent.CHECK_SCENE) {
            console.log("收到回前台通知", payload);
        }
    },
});
const sdk = manager.getPlatform();

// 登录仅在小游戏渠道可用；桌面与移动浏览器 autoLogin() 返回 false。
if (sdk.autoLogin()) {
    void sdk.login().then((code) => {
        // 将临时登录码交给游戏服务端换取会话，不直接当作长期用户身份。
    }).catch(console.error);
}

// 激励广告仅在回调为 true 时发放奖励。
sdk.showRewardAd((completed) => {
    if (completed) {
        // 发放观看奖励
    }
});

// 插屏广告结果对应展示回调。
sdk.showInterstitialAd((shown) => {
    console.log("插屏展示结果", shown);
});
```

### 抖音／快手／B 站侧边栏复访接入示例

```typescript
import type { PlatformBase, PlatformShowInfo } from "@hysf/core-cocos";

async function openSidebarDialog(platform: PlatformBase): Promise<() => void> {
    // 1. 检测宿主是否支持侧边栏入口，决定大厅是否显示侧边栏按钮。
    const available = await platform.checkSidebarAvailableAsync();
    if (!available) {
        return () => {};
    }

    // 2. 根据冷启动或最近一次回前台快照切换按钮状态（“领取奖励”或“去侧边栏”）。
    let canClaimReward = platform.isFromSidebar();

    // 3. 弹窗打开期间订阅切回前台快照，玩家从侧边栏卡片复访时实时刷新。
    const unsubscribe = platform.addShowListener((info: PlatformShowInfo) => {
        if (info.isFromSidebar) {
            canClaimReward = true;
            // 刷新界面为可领奖状态
        }
    });

    // 4. 玩家点击“去侧边栏”按钮时发起宿主跳转。
    if (!canClaimReward) {
        const navigated = await platform.navigateToSidebarAsync();
        console.log("跳转侧边栏结果", navigated);
    }

    // 5. 弹窗关闭时调用返回函数退订监听。
    return unsubscribe;
}
```

<a id="channel-extensions"></a>

## 渠道特有扩展

通用能力均定义在 `PlatformBase` 上。以下方法仅存在于对应渠道子类，调用前请通过 `platform instanceof ...` 缩窄类型：

| 渠道类 | 特有方法 / 行为 |
| --- | --- |
| `PlatformWechat` | `checkIsAddedToMyMiniProgram(cb)`、`createUserInfoButton(options)`、`registerAudioInterruption(onBegin, onEnd)`；自动读取 `wx.getWindowInfo().safeArea` 并注册右上角菜单分享与收藏；`setFrameRate` 同步更新 `cc.game.frameRate` |
| `PlatformBytedance` | `getFeedGameChannel()`、`checkFeedSubscribeStatus(cb)`；日志优先写入 `tt.getLogManager`；`setFrameRate` 同步更新 `cc.game.frameRate`；冷启动通过 `getLaunchOptionsSync` 与 `getAppInfoSync` 联合读取侧边栏来源字段 |
| `PlatformKs` | `addCommonUse(options)`；`checkScene` 走 `ks.checkSliderBarIsAvailable`；登录默认 `force: true` |
| `PlatformBl` | `leaveMiniGame(options)`；`restartMiniProgramSync` 内部转调 `leaveMiniGame`；冷启动／回前台兼容从 `options.query.scene` 覆盖 `enterScene` |

## 公共 API 速查

### `PlatformManager`

| 入口 | 用途 |
| --- | --- |
| `PlatformManager.getInstance()` | 获取平台管理器单例 |
| `init({ getConfigUrl, onEvent? })` | 识别当前平台、计算 `configUrl` 并登记全局事件转发回调 |
| `getPlatform()` | 获取当前平台适配器（缓存实例），首次调用触发 `initNative()` |
| `getDeviceType()` | 返回当前运行设备的 `PLATFORM_TYPE` |
| `getSystemType()` | 返回 Creator 报告的 `sys.os` |

### `PlatformBase` 核心成员

| 入口 | 用途 |
| --- | --- |
| `platformType` / `safeArea` / `enterScene` | 当前平台枚举、安全区 `{ top, bottom }`、最近一次入口场景字符串 |
| `lastShowInfo` | 最近一次冷启动或切回前台的不可变 `PlatformShowInfo`（`scene`、`launchFrom`、`location`、`isFromSidebar`） |
| `addShowListener(listener)` / `removeShowListener(listener)` | 多播订阅／退订回前台快照刷新；单个监听者抛异常会被隔离记录 |
| `autoLogin()` / `login(interactive?)` | 查询是否支持原生登录 / 返回 `Promise<string>` 登录码。省略参数沿用原渠道行为，抖音与快手可传 false 静默取码，详见[后台登录](Login.md) |
| `showRewardAd(callback)` / `showInterstitialAd(callback?)` | 播放激励广告／展示插屏广告（两者共享互斥锁） |
| `checkScene(callback)` / `checkSidebarAvailableAsync()` | 回调版／Promise 版检查侧边栏入口是否可用 |
| `navigateToScene(options?)` / `navigateToSidebarAsync(options?)` | 回调版／Promise 版跳转侧边栏入口 |
| `checkSideBar()` / `isFromSidebar()` | 判断最近一次启动或回前台是否来自侧边栏 |
| `checkDesktop()` / `checkshortcut(options?)` / `addshortcut(options?)` | 桌面快捷入口判定、查询与添加 |
| `shareApp(callback?, options?)` | 发起原生好友分享 |
| `authorize` / `checkAuthorize` / `openSetting` / `getUserInfo` | 权限申请、授权状态查询（`0` 已授权 / `1` 未设置 / `2` 拒绝）、设置页与用户资料 |
| `requestSubscribeMessage` / `checkSubscribe` | 订阅消息请求与引导状态查询 |
| `setUserCloudStorage` / `getInviterSync` / `vibrateShort` / `savePictureToAlbum` | 云存储、邀请人读取、短振动、本地或网络图片保存相册 |
| `getUpdateManager` / `restartMiniProgramSync`（兼容 `RestartMiniProgramSync`）/ `reportScene` / `setFrameRate` / `log` | 版本更新、重启、场景耗时上报、帧率与平台调试日志 |

<a id="sdk-events"></a>

### `SdkEvent` 触发清单

| 事件枚举 | 触发状态 | 触发时机与 `payload` |
| --- | --- | --- |
| `SdkEvent.CHECK_SCENE` | 主动触发 | 小游戏切回前台更新启动参数后，payload 为原生 `onShow` 参数 |
| `SdkEvent.AUTHORIZE_FINISH` | 主动触发 | `getUserInfo` 成功或微信授权按钮返回用户资料时，payload 为 `userInfo` |
| `SdkEvent.SHARE_APP` | 主动触发 | 主动分享或右上角菜单分享时，payload 为分享参数或结果 |
| `SdkEvent.SHARE_TIMELINE` | 主动触发 | 微信菜单触发分享到朋友圈时 |
| `SdkEvent.ADD_TO_FAVORITES` | 主动触发 | 微信菜单触发收藏时 |
| `SdkEvent.ADD_DESKTOP` | 主动触发 | `addshortcut` 成功回调时，payload 为原生结果 |
| `SdkEvent.UPDATE_MY_AUTHORIZE` | **预留（未触发）** | 当前库不主动触发，请勿依赖它接收授权回调 |
| `SdkEvent.AD_CLICK` / `AD_BTN_SHOW` / `AD_FINISH` | **预留（未触发）** | 当前库不主动触发，广告结果请以 `showRewardAd` / `showInterstitialAd` 回调为准 |

## 生命周期、失败与排错

- **必须先 `init` 再 `getPlatform`**：未调用 `PlatformManager.init()` 直接调用 `getPlatform()` 会抛出错误；`initNative()` 内部幂等，重复调用 `getPlatform()` 只会注册一次原生监听。
- **激励与插屏共享广告互斥锁**：一个广告请求尚未完成时，另一个激励或插屏请求会记录警告并直接回调 `false`，不会排队。
- **广告自动重试、故障重建与超时防卡死**：
  - 首次 `ad.show()` 失败且广告实例提供 `load()` 时，会自动 `load()` 并重试一次 `show()`。
  - 广告展示失败或展示期间触发 `onError` 时，会解绑监听、尝试调用 `destroy()` 并清除缓存实例，下次请求将重建新实例。
  - 激励广告展示后带有 90 秒关闭超时保护，防止宿主漏发 `onClose` 导致整个运行会话永久锁死广告。
- **抖音侧边栏判定规则**：命中 `021001`、`021036`、`101001`、`101036` 之一，或满足 `launchFrom === "homepage" && location === "sidebar_card"`（同时兼容 `launch_from` 字段，冷启动自动尝试合并 `tt.getAppInfoSync()`）均判定为侧边栏进入。
- **微信分享估算与超时保护**：微信小游戏不提供可靠的好友分享结果回调，`PlatformWechat.shareApp` 通过回到前台的耗时是否达到 4000ms 估算结果，并带有 60 秒待处理超时兜底，防止异常未触发 `onShow` 时永久阻塞后续分享。
- **排错日志定位**：平台关键步骤与失败原因统一输出 `[Core.Platform] <CHANNEL> ...` 日志（抖音在原生 `LogManager` 就绪后同步转发到抖音原生日志）；若真机广告返回 `false`，先在控制台或渠道日志中核对广告位是否配置、是否触发互斥或宿主返回了具体错误码。

## 关联文档

- [快速开始](<QuickStart.md>)：最小启动模板与接入步骤。
- [AppConfig 与 PlatformType](<AppConfig.md>)：马甲配置字段与渠道识别规则。
- [ContentVariant](<ContentVariant.md>)：浏览器调试期的内容变体覆盖。
- [开发、验证与发布](<Development.md>)：维护者测试工程与四渠道真机验证指南。
