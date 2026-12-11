# Hysf Core Cocos

Hysf Core Cocos 是面向 Cocos Creator 3.8.8 小游戏项目的共享运行库，以 npm 包 `@hysf/core-cocos` 通过 Git 标签发布。已有基础能力满足需求时，优先复用包内模块。

**本文是使用导航，不是全部 API 手册。** 开发者与 Agent 应先按任务找到模块，再阅读该模块的前置条件、示例、生命周期和限制；不要仅凭能力名称推断接口或渠道支持。

## 版本与安装

- 当前包版本：**0.2.0**，版本及依赖以 [package.json](<package.json>) 为准。
- 目标引擎版本：**Cocos Creator 3.8.8**。
- 开发仓库包含基于 Node 的核心逻辑单元测试（`npm test`）和 Creator 平台测试工程；自动化测试与浏览器预览仅验证通用逻辑与模拟行为，不代替各小游戏渠道真机验证。
- 查阅文档时切换到项目锁定的版本标签或提交；升级时查阅目标版本，不将默认分支说明直接套用到旧版本。

在 Cocos Creator 项目的根目录安装固定版本标签：

```powershell
npm install "git+https://github.com/Allenccczh/hysf-core-cocos.git#v0.2.0"
```

将使用方项目生成或更新的 `package.json` 和 `package-lock.json` 一并纳入版本控制，不直接跟随开发分支；其他成员拉取后可使用 `npm ci` 安装锁定版本。`@dn-sdk/minigame@1.5.11` 会随包安装，但其初始化和上报由接入项目负责。

## 快速开始（推荐）

按 [快速开始](<docs/QuickStart.md>) 在项目启动脚本中集中定义 `AppConfigItem`，调用 `PlatformManager.getInstance().init(...)` 并获取平台实例即可跑通平台识别、登录、广告与侧边栏复访流程。

仓库内的 `examples/platform-sdk-test` 是维护者用于浏览器与真机点测的独立验证工程，**不包含在通过 npm 安装的包产物内**；其使用方式见[开发、验证与发布](<docs/Development.md>)。

## 在业务脚本中引用

业务脚本统一从包根 `@hysf/core-cocos` 导入（包清单通过 `exports` 仅暴露包根入口，提供 ESM 与 `.d.ts` 类型声明）：

```typescript
import { AppConfig, ContentVariant, PLATFORM_TYPE, PlatformManager, SdkEvent } from "@hysf/core-cocos";
import type { AppConfigItem, PlatformBase, PlatformShowInfo } from "@hysf/core-cocos";
```

业务代码优先依赖 `AppConfig`、`PlatformManager`、`PlatformBase`、`ContentVariant` 等通用入口；除非明确需要某渠道特有扩展（见[渠道特有扩展](<docs/Platform.md#channel-extensions>)），不要直接实例化具体渠道适配器类。

`cc` 模块由 Cocos Creator 运行时提供，各小游戏渠道原生全局对象（`wx`、`tt`、`ks`、`bl`）由对应宿主小游戏环境提供；本包不负责安装小游戏宿主运行环境或自动初始化第三方统计 SDK。

## 按任务查找使用说明

| 业务需求 | 模块 | 使用说明 |
| --- | --- | --- |
| 识别当前运行渠道、按平台生成远端配置地址 | PlatformType | [平台识别与配置地址](<docs/AppConfig.md#platform-type>) |
| 马甲 Game ID 注册、选用与多渠道广告位／分享／订阅配置 | AppConfig | [应用配置管理](<docs/AppConfig.md#app-config>) |
| 平台初始化、登录、激励／插屏广告、分享、侧边栏与桌面入口、回前台监听 | Platform SDK | [平台接入与能力矩阵](<docs/Platform.md#support>) |
| 微信授权按钮／音频中断、抖音信息流订阅、快手常用入口、B 站退出等 | Platform SDK | [渠道特有扩展](<docs/Platform.md#channel-extensions>) |
| 桌面或移动浏览器本地预览指定 Game ID 与渠道内容变体 | ContentVariant | [内容变体预览](<docs/ContentVariant.md>) |

## 接入前必读

按业务场景所需的能力选择以下接入步骤。

1. **先注册并选用应用配置**：在启动阶段通过 `AppConfig.register` 注册马甲配置（`gameID` 必须为正整数），并调用 `AppConfig.setCurrentGameID` 选定当前马甲，早于广告、分享或订阅调用，见[应用配置管理](<docs/AppConfig.md#app-config>)。
2. **启动时初始化并尽早获取平台实例**：调用 `PlatformManager.getInstance().init(...)` 后，尽早调用一次 `getPlatform()` 完成冷启动参数采集与原生 `onShow` 监听注册；不要在业务交互发生时才首次初始化原生监听，见[平台接入说明](<docs/Platform.md>)。
3. **按渠道矩阵处理模拟与不支持能力**：桌面浏览器（`WINDOWS`）和移动浏览器（`WEBMOBILE`）仅模拟激励广告与分享成功，不支持原生登录、插屏和侧边栏；**微信插屏当前已禁用**、哔哩哔哩当前不支持插屏，见[渠道能力支持矩阵](<docs/Platform.md#support>)。
4. **明确事件与第三方 SDK 边界**：`SdkEvent` 中仅有部分事件由平台适配器主动触发，业务监听前请核对[事件触发清单](<docs/Platform.md#sdk-events>)；随包安装的 `@dn-sdk/minigame` 由业务项目自行初始化。
5. **正确使用内容变体预览**：`ContentVariant` 覆盖仅在桌面与移动浏览器生效，小游戏运行环境始终返回实际 `AppConfig` 与实际渠道，见[内容变体预览](<docs/ContentVariant.md>)。

## 升级、开发与发布

- 包的构建、单元测试、`examples/platform-sdk-test` 联调与 Git 标签发布流程见[开发、验证与发布](<docs/Development.md>)。
- npm 安装包通过 [package.json](<package.json>) 的 `files` 字段保留编译产物 `dist/`、使用文档 `docs/` 及本导航页，不包含仓库源码 `src/`、单元测试 `tests/` 与测试工程 `examples/`。无法访问远端仓库时，可直接查阅 `node_modules/@hysf/core-cocos/` 中随包提供的文档与 `.d.ts` 类型声明。
