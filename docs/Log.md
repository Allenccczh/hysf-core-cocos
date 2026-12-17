[返回包首页](<../README.md>)

# Log：按功能分类的统一日志

## 作用与入口

`CoreLog` 为 `@hysf/core-cocos` 底层模块及业务代码提供按 `LogCategory` 分类或自定义字符串标签控制的统一日志入口。默认开启错误保护（`alwaysLogErrors = true`），即使关闭某个分类，错误与异常仍会保留输出，方便排查线上或接入问题。

## 配置日志

在游戏启动入口显式调用 `CoreLog.configure(config)`，早于 `PlatformManager`、命令调度或其他模块输出日志：

```typescript
import { CoreLog, LogCategory, LogConfig } from "@hysf/core-cocos";

const logConfig = LogConfig.createDefault({
    categories: {
        [LogCategory.Command]: false,
        [LogCategory.Platform]: true,
    },
    alwaysLogErrors: true,
    customTagEnabled: true,
});

CoreLog.configure(logConfig);
```

## 默认开关

| 分类（`LogCategory`） | 默认启用 | 典型内容 |
| --- | --- | --- |
| `Stage` | 是 | 阶段与业务流程状态 |
| `Login` | 是 | 业务登录流程 |
| `Sdk` | 是 | 第三方 SDK 接入 |
| `UI` | 是 | 界面管理 |
| `Platform` | 是 | 平台初始化、登录、广告、分享与侧边栏诊断 |
| `Audio` | 是 | 音乐与音效 |
| `Net` | 是 | `HttpTextRequester` / `HttpJsonRequester` 请求与重试 |
| `Config`（`12`） | 是 | 远程配置加载与解析 |
| `Record`（`13`） | 是 | 本地记录、变更通知与 `doRecord` 业务上报 |
| `Save`（`14`） | 是 | 云存档开关、解析、合并、上传结果与队列失败 |
| `Resource` | 否 | 资源加载与句柄生命周期 |
| `Pool` | 否 | 对象池复用与回收 |
| `Load` | 否 | 加载进度与步骤 |
| `Command` | 否 | 命令启动、完成与取消 |

## 最小使用示例与公共 API

```typescript
import { CoreLog, LogCategory } from "@hysf/core-cocos";

CoreLog.log(LogCategory.Stage, "进入大厅");
CoreLog.warn(LogCategory.Platform, "广告位未配置");
CoreLog.error(LogCategory.Login, "登录失败", error);

// 使用自定义字符串标签（输出格式为 [Inventory] 道具已发放）
CoreLog.log("Inventory", "道具已发放", { itemId: 1001 });

// 昂贵日志构造前先判断开关
if (CoreLog.isEnabled(LogCategory.Command)) {
    CoreLog.log(LogCategory.Command, "详细队列快照", snapshot);
}
```

| 入口 | 用途 |
| --- | --- |
| `LogConfig.createDefault(options?)` | 创建带默认开关和可选覆盖项的配置实例 |
| `LogConfig.isEnabled(category)` / `setEnabled(category, enabled)` | 查询或切换分类开关；未定义分类在 `setEnabled` 时抛出 `RangeError` |
| `LogConfig.alwaysLogErrors` / `setAlwaysLogErrors(enabled)` | 查询或设置错误保护 |
| `LogConfig.customTagEnabled` / `setCustomTagEnabled(enabled)` | 查询或设置自定义标签总开关 |
| `CoreLog.configure(config \| null)` | 注入或清除全局配置；传 `null` 恢复未配置状态 |
| `CoreLog.isEnabled(category)` / `isErrorEnabled(category)` | 查询内置分类的普通／错误输出状态 |
| `CoreLog.isTagEnabled(tag)` / `isTagErrorEnabled(tag)` | 查询自定义标签的普通／错误输出状态；空白标签抛错 |
| `CoreLog.log` / `warn` / `error(target, ...args)` | 按内置分类或自定义标签输出日志，支持附带对象和异常上下文 |

## 漏配、生命周期与排错

- **未配置时**：所有分类与合法标签均放行，且在**首次实际输出**前自动打印一次警告 `[CoreLog] LogConfig is not configured; using default log settings (all categories enabled).`；纯查询 `isEnabled` 不会触发漏配警告。
- **平台诊断联动**：`PlatformBase` 与抖音 `PlatformBytedance` 的诊断日志均受 `LogCategory.Platform` 控制；关闭 `Platform` 分类后，抖音原生 `LogManager` 与控制台都会停止输出平台普通／警告日志。
- **保留异常对象**：上报异常时直接将 `error` 作为参数传入 `CoreLog.error`，不要手动转字符串丢失堆栈。

## 关联文档

- [Platform SDK](<Platform.md>)：`Platform` 分类控制平台初始化、登录与广告诊断。
- [Common](<Common.md>)：`Command` 分类控制命令生命周期诊断。
- [Net](<Net.md>)：`Net` 分类控制 HTTP 请求与重试日志。
