[返回包首页](<../README.md>)

# 存量 Cocos 项目渐进式迁移指南（以 `richKnit` 为例）

本文面向已有一套自研 `assets/scripts/` 底层脚本的存量 Cocos Creator 3.8.x 项目（例如 `richKnit`），说明如何在**不一次性大重构**的前提下，按阶段将通用底层能力平滑切换到 `@hysf/core-cocos`，同时把业务耦合模块留在项目内。

## 1. 模块对照与边界划分

### 迁入 `@hysf/core-cocos` 的通用能力

| 存量项目旧实现 | `@hysf/core-cocos` 新入口 | 关键收益与注意事项 |
| --- | --- | --- |
| `core/Logger.ts` + 业务 `LogConfig` | `CoreLog` + `LogConfig` + `LogCategory` | 去除业务 `IPU` 耦合；默认 `alwaysLogErrors = true` 防止关闭分类时吞错；支持自定义字符串标签 |
| `core/EventManager.ts`（`g_eventManager`） | `EventBus<TEvents>` | 强类型事件映射、多实例隔离、幂等退订函数、快照遍历防回调中增删错乱 |
| `core/CommandBank.ts`（`g_commandBank`） | `Command` / `AsyncCommand` / `CommandScheduler` | 修复 `finished` 恒 `true` 与异常破坏执行栈缺陷；提供完整五状态机与失败传播取消 |
| `core/Module.ts` / `Singleton.ts` | `Module` / `ModuleManager` / `Singleton` | 补齐启动失败自动反序回滚、迟注册下帧启动、反序停止；剔除弱类型 `ContextStack` |
| 散落的 `localStorage` 直调 | `LocalStorage` | 统一兼容 `sys.localStorage` 与浏览器 `localStorage`，缺键返回 `null`，内置异常保护 |
| `common/TimeAssit.ts` | `TimeAssit` | **修复原周／月重置空桩（返回毫秒）缺陷**，剔除 `LanguageControl` 依赖 |
| `record/RecordControl.ts` | `RecordControl` + `CoreRecord` | 默认本地存储，可通过 [SaveManager](Save.md) 开启统一同步 |
| `net/HttpTextRequester.ts` / `HttpJsonRequester.ts` | `HttpTextRequester` / `HttpJsonRequester` | 统一收口到 `LogCategory.Net` 日志，并保留超时与指数/固定间隔重试 |
| `load/LoadModule.ts` | `LoadCommand` / `AsyncLoadCommand` / `LoadProgressTracker` / `LoadPipeline` | 剥离 `gamemain` / `LoginCommand` 业务硬编码，保留 `dependsOn` DAG 拓扑分层与连续进度 |
| `resource/ResourceManager.ts` | `ResourceManager` + `ResourceHandle<T>` + `SwitchSceneCommand` | 统一泛型管线 + 幂等句柄防误释放，保留 `/spriteFrame` 补齐、图集失效自愈与远程图销毁 |
| `resource/NodePoolManager.ts` | `NodePool` + `ResourceManager.registerNodePool` | 拆分独立池与托管池；`unregisterNodePool` 等待活动节点归还后再释放 Prefab，避免野引用 |
| `ui/UIManager.ts` / `UIBase.ts` | `UIManager` / `UIBase` / `SafeAreaFitter` | `@ccclass("hysf.*")` 命名空间隔离，可与旧版并存；通过 `onClosingAsync()` 解耦 `UIAutoAni` |
| `start/scripts/perform/AudioManager.ts` | `AudioManager`（2D） | 补齐切歌请求代际防竞态、`oncePerFrame` 同帧合批、停用自动释放句柄与微信音频中断联动 |

### 明确保留在业务项目内的模块

以下模块强依赖特定项目协议、美术资源、词典或编辑器习惯，**不要迁入 Core**：

- `game/`（玩家存档、业务数据中心）、登录界面、`stage/`（关卡状态机）
- 项目专用短连接协议及弹窗提示。通用请求和登录流程见 [Net](Net.md) 和 [Login](Login.md)。
- `i18n/`（项目多语言词典与插件桥接）
- `ui/GlobalClickAudio.ts`（绑定特定音效路径 `"audio/click"` 的全局点击反馈）
- `common/scripts/perform/UIAutoAni.ts`（项目自定义弹窗入场／退场动效）
- `controller/GController*`（重编辑器态状态控制器）

---

## 2. 典型业务解耦写法

### 2.1 `RecordControl` 与业务 `ShortConnect` 解耦

使用[统一云存档](Save.md)时，移除自行上报 `/sc_record/updateRecord` 的逻辑，避免重复上传。先核对[记录键名与整数范围](Record.md)。仅在关闭内置云同步、沿用其他业务协议时，才通过 `onChange` 自行上报。

```typescript
import { RecordControl } from "@hysf/core-cocos";
// 业务层自己的短连接模块
import { ShortConnect } from "./net/ShortConnect";

const unsubscribeRecordSync = RecordControl.getInstance().onChange((event) => {
    // 由业务决定是否节流、何时上报以及失败如何兜底
    void ShortConnect.reportRecordChange({
        key: event.key,
        value: event.value,
        deadline: event.deadline,
    });
});
```

### 2.2 `UIAutoAni` 接入 `UIBase.onClosingAsync()`

Core 的 `UIManager` 不直接依赖任何动效组件。业务可在项目内提供一个薄封装基类 `ProjectUIBase`，把现有的 `UIAutoAni` 接入 `onClosingAsync()`：

```typescript
import { _decorator } from "cc";
import { UIBase } from "@hysf/core-cocos";
import { UIAutoAni } from "./perform/UIAutoAni";

const { ccclass } = _decorator;

@ccclass("ProjectUIBase")
export abstract class ProjectUIBase<TParams = unknown> extends UIBase<TParams> {
    public override async onClosingAsync(): Promise<void> {
        const autoAni = this.node.getComponent(UIAutoAni);
        if (autoAni) {
            await autoAni.playClose();
        }
    }
}
```

### 2.3 迁移游戏服短连接

从 `@hysf/core-cocos` 导入 `ShortConnect`，先调用 `initialize(serverUrl)`。回调接口保留原有前四个参数，删除 `showFailToast`，通过闭包传递额外参数。业务失败也会回调。需要捕获传输错误或业务异常时使用 `sendRequestAsync`，由接入方展示提示。

---

## 3. 推荐 4 步渐进替换顺序

由于 Core 的组件均采用 `@ccclass("hysf.UIBase")` / `@ccclass("hysf.UIManager")` / `@ccclass("hysf.AudioManager")` / `@ccclass("hysf.SafeAreaFitter")` 注册，**不会与旧项目的 `@ccclass("UIManager")` 或 `@ccclass("AudioManager")` 冲突**，因此可以分批安全替换：

1. **第 1 步（纯基础层，风险最低）**：启动入口接入 `CoreLog.configure(LogConfig.createDefault())`，替换 `TimeAssit`、`LocalStorage`、`RecordControl` 与 `HttpJsonRequester`。
2. **第 2 步（调度与加载层）**：在项目唯一启动宿主挂载 `ModuleManager.getInstance().tick(dt)`，将启动加载流改写为 `LoadPipeline` + `AsyncLoadCommand` + `LoadProgressTracker`。
3. **第 3 步（资源与对象池层）**：新功能优先使用 `ResourceManager.getAssetAsync` / `getNodeAsync` / `releaseNode` 与 `ResourceHandle<T>`，逐步淘汰旧 `g_resourceManager` 裸对象释放。
4. **第 4 步（表现层）**：新面板继承 `ProjectUIBase`（派生自 Core `UIBase`），将音频节点切换为 Core `AudioManager` 并绑定 `bindPlatformAudioInterruption`，最后在旧面板迁完后移除旧 `assets/scripts/ui/` 与 `perform/AudioManager.ts`。
