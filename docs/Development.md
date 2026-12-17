[返回使用导航](<../README.md>)

# 开发、验证与发布

本文面向 `@hysf/core-cocos` 维护者，区别于业务项目的[使用导航](<../README.md#按任务查找使用说明>)。包源码仓库、npm 安装产物与测试验证工程不是同一份文件树；不要把 `examples/platform-sdk-test` 或 `tests/` 当作业务项目安装 npm 包后自带的内容。

## 工程与发布边界

| 环境 | 包含内容与用途 |
| --- | --- |
| 包仓库 `main` | TypeScript 源码 `src/`、编译产物 `dist/`、使用文档 `docs/`、单元测试 `tests/` 与平台点测工程 `examples/platform-sdk-test/`。 |
| npm 安装产物（Git tag） | 受 [package.json](<../package.json>) 的 `files` 字段控制，包含 `dist/`、`docs/`、根 `README.md` 与 `package.json`；剔除 `src/`、`tests/` 与 `examples/`。 |
| 验证工程 `examples/platform-sdk-test` | 独立的 Cocos Creator 3.8.8 工程，通过 `file:../..` 引用本地编译产物 `dist/`，用于浏览器预览与四渠道真机联调。 |
| 业务工程 | 通过固定 Git tag 安装 `@hysf/core-cocos`；自行维护启动脚本、多马甲配置、远端配置地址与 `@dn-sdk/minigame` 初始化。 |

仓库主要文件结构（均相对于包仓库根目录）：

```text
HysfCoreDev_Cocos/
├── src/                        # TypeScript 源码，公开入口为 src/index.ts
├── dist/                       # tsc 生成的 ESM (.js) 与类型声明 (.d.ts)，随 Git 发布提交
├── docs/                       # 随包发布的模块手册、快速开始与维护文档
├── tests/                      # 基于 node:test 的单元测试（不随 npm 包发布）
├── examples/platform-sdk-test/ # Cocos Creator 3.8.8 平台验证工程（不随 npm 包发布）
├── AGENTS.md                   # 仓库开发与审查约定
├── package.json
├── package-lock.json
├── README.md                   # 面向使用方与 Agent 的根导航页
└── tsconfig.json
```

## 开发与构建

- 目标引擎版本：**Cocos Creator 3.8.8**；TypeScript 编译依赖锁定在 `package-lock.json`。
- 在仓库根目录安装依赖并编译：

```powershell
npm ci
npm run build
```

- `npm run build` 会运行 `tsc -p tsconfig.json` 生成 `dist/` 中的 ESM 与 `.d.ts`。**每次修改 `src/` 后必须重新构建，并将 `dist/` 与源码改动一并审查和提交**，否则通过 Git URL 安装的接入项目无法获得最新编译产物。
- 公开 API 统一由 `src/index.ts` 导出；测试专用辅助函数（如 `resetAppConfigForTests`、`resetPlatformManagerForTests`）不从 `src/index.ts` 导出，对外受 `package.json` 的 `exports` 字段隔离。
- 平台适配器内部诊断日志统一经由 `PlatformBase.log` / `logInfo` / `logWarn` 输出，并在抖音渠道同步转发到原生 `LogManager`；普通 Creator 脚本使用 `cc` 的 `log`、`warn`、`error`。

## 源码单元测试

**以下是维护时应执行的验证步骤，不是对任意提交或所有渠道真机行为均已全面验证的声明。**

在仓库根目录执行：

```powershell
npm test
```

- `pretest` 会自动先运行 `npm run build`，再使用 Node 内置测试运行器执行 `tests/*.test.mjs`。
- 由于部分源码从 `"cc"` 导入 `sys` 和 `game`，测试进程通过 `tests/register-cc-mock.mjs` 注册 ESM 模块钩子，将 `"cc"` 重定向到可控的 `tests/cc-mock.mjs`，不修改任何生产代码导入路径，也不引入第三方测试框架。
- 当前覆盖范围：`Log` 分类配置与错误保护、`Common`（`Singleton` / `EventBus` / `ModuleManager` / `CommandScheduler` / `LocalStorage` / `TimeAssit`）、`Record`、`Net`、`Load`（`LoadCommand` / `LoadProgressTracker` / `LoadPipeline`）、`Pool`（`NodePool`）、`Resource`（`ResourceHandle` / `ResourceManager` / `SwitchSceneCommand`）、`UI`（`UIBase` / `UIManager` / `SafeAreaFitter`）、`Audio`（2D `AudioManager`），以及 `AppConfig`、`PlatformType`、`ContentVariant`、`PlatformManager` 与四渠道适配器。

## 平台 SDK 测试场景

在仓库根目录运行以下命令。测试工程通过 `file:../..` 依赖本地 `dist/`，修改源码后重新执行构建并同步测试工程依赖即可验证当前代码：

```powershell
npm ci
npm run build
npm --prefix examples/platform-sdk-test ci --install-links
```

> [!TIP]
> Cocos Creator 3.8.8 会将 `node_modules/@hysf/core-cocos` 的编译分包缓存在 `examples/platform-sdk-test/temp/programming/`，更新依赖后通常不会自动重编 `node_modules` 分包。若预览时仍运行旧版 SDK 代码，请在 Creator 中执行 **开发者 → 缓存 → 清除脚本编译缓存**（或重启 Creator）后再预览。

### 浏览器预览

用 **Cocos Creator 3.8.8** 打开 `examples/platform-sdk-test`，在资源管理器双击 `PlatformSdkTest`，选择浏览器预览：

- 桌面浏览器显示 `WINDOWS`，移动浏览器显示 `WEBMOBILE`。
- 场景运行时会自动按两列铺齐全部 Cocos 平台能力入口（登录、分享、激励／插屏广告、侧边栏检测与跳转、桌面快捷方式查询与添加、用户授权／设置／资料、订阅消息查询与请求、短振动、帧率切换、云存储、保存相册、版本更新管理器、场景上报与环境信息、`ContentVariant` 变体切换、渠道特有能力），并提供 **自检底层模块**（一键验证 `CoreLog`/`EventBus`/`Record`/`TimeAssit`/`ModuleManager`/`CommandScheduler`/`LoadPipeline`/`UIManager`/`SafeAreaFitter`/`AudioManager`）与 **切换诊断日志**（运行时开关 `Resource`/`Pool`/`Load`/`Command` 分类日志）。末行进入 **云存档测试**。
- 在浏览器预览中，激励广告与分享返回模拟成功，`ContentVariant` 可切换预览变体，其余原生小游戏能力会按不支持处理并输出 `[Core.Platform] <CHANNEL> ...` 诊断日志。

### 云存档验证

在 PlatformSdkTest 点击“云存档测试”。开关立即生效，返回首页不会关闭。可先开启再回首页测试登录，也可登录后开启。两页复用一次登录，浏览器沿用远程配置，测试场景自动恢复领先的关卡。正式游戏由业务决定恢复时机。

填写关卡或 Key、可选 CustomKey 和永久记录 Value。切换键名只预览本地值。点击“同步存档”才提交，开启且未登录时会启动登录。提交提示不代表服务器已确认。

测试[业务日志](Record.md#业务日志上报)时，先在首页登录，再进入“云存档测试”。依次填写 Reason、CustomReason 和 CustomData，例如 `STAGE`、`startStage`、`{"stageID":1001}`。后两项可留空。点击“上报日志”只发起一次 `/sc_doRecord` 请求，云存档关闭时也可用。开启 `Record` 后在控制台搜索 `[doRecord]` 查看结果，云存档诊断由 `Save` 控制。

本机 8300 测试服启动后，在包根目录单独运行以下命令。每次会新建一个 qaSave 前缀的调试账号并保留在测试库中。脚本用进程内临时存储模拟重启，独立回读同一账号验证上传，无需调整示例的配置。

```powershell
npm run build
node --import ./tests/register-cc-mock.mjs tests/save-8300.mjs
```

### 渠道真机测试

`examples/platform-sdk-test` 严格按照 [Quick Start](<QuickStart.md>) 的使用者接入路径组织代码：

- `examples/platform-sdk-test/assets/QuickStartAppConfigs.ts`：集中维护 `CURRENT_GAME_ID` 与全部 `AppConfigItem`（广告位、分享与订阅模板、相册测试路径的唯一配置源）。
- `examples/platform-sdk-test/assets/PlatformBootstrap.ts`：封装 `AppConfig` 注册/选用与 `PlatformManager` 初始化。
- `examples/platform-sdk-test/assets/PlatformSdkTest.ts`：通过 `bootstrapPlatform()` 启动并点测所有平台接口。

真机验证步骤：

1. 在 `examples/platform-sdk-test/assets/QuickStartAppConfigs.ts` 中将 `CURRENT_GAME_ID` 切换到要测试的马甲（已同步 Unity 工程的 `MAIN_GAME_ID = 1`、`GAME_ID_5386 = 5386`、`GAME_ID_9086 = 9086` 微信／抖音广告位；使用其他 AppID 时请替换，快手广告位和哔哩哔哩激励广告位按需自行填写；哔哩哔哩适配器当前不提供插屏）。
2. 在 Creator 构建面板选择目标小游戏平台（微信、抖音、快手或哔哩哔哩），将 `PlatformSdkTest` 设为启动场景，填写与上述配置匹配的 AppID，再通过对应渠道开发者工具预览到真机。
3. 在真机上依次验证：
   - 核对顶部显示的当前平台与 `GameID`；
   - 在 `QuickStartAppConfigs.ts` 确认当前 Game ID 和 `configUrl`，点击登录后确认配置、平台身份兑换和游戏服登录的顺序及 `playerID`。桌面和移动浏览器使用调试账号并跳过 Portal。URL 留空时应显示“请先配置远程配置地址”，详见[三阶段接入](Login.md)。
   - 激励广告分别验证**完整观看**和**提前关闭**的回调结果；
   - 插屏广告能否正常展示（微信插屏当前已禁用、返回 `false`，B 站不支持插屏；抖音／快手回调对应展示结果，关闭行为在真机直接观察）；
   - 侧边栏检测、跳转与侧边栏卡片复访后的顶部状态栏实时刷新；
   - 分享、桌面快捷方式、授权／用户信息、订阅消息、短振动、帧率切换、版本更新及各渠道特有能力（微信已添加检测、抖音信息流订阅、快手添加常用、B 站退出／重启）。

真机／渠道构建结果应单独记录，不能用单元测试或浏览器模拟成功代替真机结论。

## 发布流程

1. 同步更新 [package.json](<../package.json>) 的 `version`、`package-lock.json` 以及根 [README.md](<../README.md#版本与安装>) 中的版本号与安装标签示例；若有新增或变更能力，同步更新对应 `docs/*.md`。
2. 在仓库根目录执行 `npm ci` 与 `npm test`（自动触发 `npm run build`），确认零编译错误、全部单元测试通过且 `dist/` 与 `src/` 同步。
3. 运行 `npm pack --dry-run`，核对发布产物列表：应仅包含 `dist/`、`docs/`、`README.md` 和 `package.json`，不夹带 `src/`、`tests/`、`examples/` 或本地缓存。
4. 若改动了公开接口、依赖或包入口，在空白 Cocos Creator 3.8.8 项目中验证 `npm install`、TypeScript 导入、浏览器预览与 Web 构建；涉及小游戏 SDK 改动时按上节验证受影响的渠道构建与真机流程。
5. 提交源码、`dist/`、文档与锁文件，创建与 `package.json` 版本一致的 `v<版本号>` 标签并推送到远端。不要移动已发布的版本标签。
