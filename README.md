# Hysf Core Cocos

Hysf Core Cocos 是面向 Cocos Creator 3.8.8 小游戏项目的共享运行库，以 npm 包 `@hysf/core-cocos` 通过 Git 标签发布。已有基础能力满足需求时，优先复用包内模块。

**本文是使用导航，不是全部 API 手册。** 开发者与 Agent 应先按任务找到模块，再阅读该模块的前置条件、示例、生命周期和限制；不要仅凭能力名称推断接口或渠道支持。

## 版本与安装

- 当前包版本：**0.6.0**，版本及依赖以 [package.json](<package.json>) 为准。
- **升级到 0.6.0**　新增 [doRecord](docs/Record.md#业务日志上报)，登录后可独立上报业务事件，无需开启云存档。[日志配置](docs/Log.md#默认开关)新增默认开启的 `Record` 和 `Save` 分类，分别控制记录与业务上报、云存档诊断。升级后如需关闭这些日志，请单独调整对应开关。
- **升级到 0.5.0**　新增[云存档与主线关卡](<docs/Save.md>)和[后台登录](<docs/Login.md>)。云存档默认关闭。[Record](<docs/Record.md>) 即使仅在本地使用，也会按服务端协议校验键名和 Int32 范围，不迁移不合规旧档。
- 目标引擎版本：**Cocos Creator 3.8.8**。
- 开发仓库包含基于 Node 的核心逻辑单元测试（`npm test`）和 Creator 平台测试工程；自动化测试与浏览器预览仅验证通用逻辑与模拟行为，不代替各小游戏渠道真机验证。
- 查阅文档时切换到项目锁定的版本标签或提交；升级时查阅目标版本，不将默认分支说明直接套用到旧版本。

在 Cocos Creator 项目的根目录安装固定版本标签：

```powershell
npm install "git+https://github.com/Allenccczh/hysf-core-cocos.git#v0.6.0"
```

将使用方项目生成或更新的 `package.json` 和 `package-lock.json` 一并纳入版本控制，不直接跟随开发分支；其他成员拉取后可使用 `npm ci` 安装锁定版本。`@dn-sdk/minigame@1.5.11` 会随包安装，但其初始化和上报由接入项目负责。

## 快速开始（推荐）

按 [快速开始](<docs/QuickStart.md>) 在项目启动脚本中集中定义 `AppConfigItem`，调用 `PlatformManager.getInstance().init(...)` 并获取平台实例即可跑通平台识别、登录、广告与侧边栏复访流程。

仓库内的 `examples/platform-sdk-test` 是维护者用于浏览器与真机点测的独立验证工程，**不包含在通过 npm 安装的包产物内**；其使用方式见[开发、验证与发布](<docs/Development.md>)。

## 在业务脚本中引用

业务脚本统一从包根 `@hysf/core-cocos` 导入（包清单通过 `exports` 仅暴露包根入口，提供 ESM 与 `.d.ts` 类型声明）：

```typescript
import {
    AppConfig,
    AudioManager,
    ContentVariant,
    CoreLog,
    HttpJsonRequester,
    LoadPipeline,
    LogCategory,
    LogConfig,
    NodePool,
    PLATFORM_TYPE,
    PlatformManager,
    RecordControl,
    ResourceManager,
    SafeAreaFitter,
    SdkEvent,
    UIBase,
    UIManager,
} from "@hysf/core-cocos";
import type { AppConfigItem, PlatformBase, PlatformShowInfo, ResourceHandle } from "@hysf/core-cocos";
```

业务代码优先依赖 `AppConfig`、`PlatformManager`、`PlatformBase`、`ContentVariant` 等通用入口；除非明确需要某渠道特有扩展（见[渠道特有扩展](<docs/Platform.md#channel-extensions>)），不要直接实例化具体渠道适配器类。

`cc` 模块由 Cocos Creator 运行时提供，各小游戏渠道原生全局对象（`wx`、`tt`、`ks`、`bl`）由对应宿主小游戏环境提供；本包不负责安装小游戏宿主运行环境或自动初始化第三方统计 SDK。

## 按任务查找使用说明

| 业务需求 | 模块 | 使用说明 |
| --- | --- | --- |
| 分类日志开关、自定义标签与错误保护 | Log | [分类日志配置](<docs/Log.md>) |
| 强类型同步事件发布、订阅与令牌退订 | Common / Events | [事件总线](<docs/Common.md#events>) |
| 顺序／并发命令、父子命令、失败传播与异步包装 | Common / Commands | [命令调度](<docs/Common.md#commands>) |
| 模块正序启动、逐帧更新、失败回滚与反序停止 | Common / Modules | [模块生命周期](<docs/Common.md#modules>) |
| 纯 TypeScript 单例基类 | Common / Singletons | [单例](<docs/Common.md#singletons>) |
| 基础类型本地键值存储 | Common / Storage | [LocalStorage](<docs/Common.md#storage>) |
| Unix 秒、本地日／周／月重置边界与数字格式化 | Common / TimeAssit | [时间工具](<docs/Common.md#time-assit>) |
| 本地整数记录、日／周／月周期计数、限次与业务日志上报 | Record | [记录与周期计数](<docs/Record.md>) · [doRecord](docs/Record.md#业务日志上报) |
| 云存档开关、关卡恢复、离线补传与上传重试 | Save / Stage | [云存档与主线关卡](<docs/Save.md>) |
| 带超时与重试的 HTTP 文本／JSON 请求、游戏服短连接 | Net | [HTTP 请求](<docs/Net.md>) |
| 独立下载配置、获取平台身份、登录游戏服 | Config / Login | [三阶段接入与迁移](<docs/Login.md>) |
| 分阶段 DAG 加载编排、带权重命令与进度汇总 | Load | [加载编排与进度](<docs/Load.md>) |
| 独立 Prefab 节点实例池（预热／借出／归还／关闭） | Pool | [节点对象池](<docs/Pool.md>) |
| Bundle 资源句柄、远程图片、托管节点池与场景切换 | Resource | [资源与场景管理](<docs/Resource.md>) |
| 分层界面管理、异步退场、缓存打开栈与安全区容器适配 | UI | [界面管理与安全区](<docs/UI.md>) |
| 2D 背景音乐防竞态切歌、同帧合批音效与中断联动 | Audio | [2D 音频管理](<docs/Audio.md>) |
| 识别当前运行渠道、按平台生成远端配置地址 | PlatformType | [平台识别与配置地址](<docs/AppConfig.md#platform-type>) |
| 马甲 Game ID 注册、选用与多渠道广告位／分享／订阅配置 | AppConfig | [应用配置管理](<docs/AppConfig.md#app-config>) |
| 平台初始化、登录、激励／插屏广告、分享、侧边栏与桌面入口、回前台监听 | Platform SDK | [平台接入与能力矩阵](<docs/Platform.md#support>) |
| 微信授权按钮／音频中断、抖音信息流订阅、快手常用入口、B 站退出等 | Platform SDK | [渠道特有扩展](<docs/Platform.md#channel-extensions>) |
| 桌面或移动浏览器本地预览指定 Game ID 与渠道内容变体 | ContentVariant | [内容变体预览](<docs/ContentVariant.md>) |
| 将存量 Cocos 项目（如 `richKnit`）渐进迁移到本核心库 | Migration | [存量项目迁移指南](<docs/MigrationGuide.md>) |

## 接入前必读

按业务场景所需的能力选择以下接入步骤。

1. **先配置日志**：在业务启动入口调用 `CoreLog.configure(LogConfig.createDefault())`，早于平台与其他模块输出日志；漏配时首次实际输出会附带一次 Warning，见[日志配置](<docs/Log.md>)。
2. **需要命令时接入帧循环**：先通过 `CommandScheduler.getInstance()` 登记调度器，再由项目唯一宿主驱动 `ModuleManager.getInstance()` 的 `start()`、`tick(dt)` 与 `stop()`，见[模块生命周期](<docs/Common.md#modules>)。
3. **先注册并选用应用配置**：在启动阶段通过 `AppConfig.register` 注册马甲配置（`gameID` 必须为正整数），并调用 `AppConfig.setCurrentGameID` 选定当前马甲，早于广告、分享或订阅调用，见[应用配置管理](<docs/AppConfig.md#app-config>)。
4. **启动时初始化并尽早获取平台实例**：调用 `PlatformManager.getInstance().init(...)` 后，尽早调用一次 `getPlatform()` 完成冷启动参数采集、原生 `onShow` 监听注册与广告预初始化，见[平台接入说明](<docs/Platform.md>)。
5. **按渠道矩阵处理模拟与不支持能力**：桌面浏览器（`WINDOWS`）和移动浏览器（`WEBMOBILE`）仅模拟激励广告与分享成功，不支持原生登录、插屏和侧边栏；**微信插屏当前已禁用**、哔哩哔哩当前不支持插屏，见[渠道能力支持矩阵](<docs/Platform.md#support>)。
6. **明确事件、网络与第三方 SDK 边界**：`SdkEvent` 中仅有部分事件由平台适配器主动触发，业务监听前请核对[事件触发清单](<docs/Platform.md#sdk-events>)；随包安装的 `@dn-sdk/minigame` 由业务项目自行初始化。

## 升级、开发与发布

- 包的构建、单元测试、`examples/platform-sdk-test` 联调与 Git 标签发布流程见[开发、验证与发布](<docs/Development.md>)。
- npm 安装包通过 [package.json](<package.json>) 的 `files` 字段保留编译产物 `dist/`、使用文档 `docs/` 及本导航页，不包含仓库源码 `src/`、单元测试 `tests/` 与测试工程 `examples/`。无法访问远端仓库时，可直接查阅 `node_modules/@hysf/core-cocos/` 中随包提供的文档与 `.d.ts` 类型声明。
