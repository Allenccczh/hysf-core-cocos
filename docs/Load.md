[返回包首页](<../README.md>)

# Load：加载编排与加权进度统计

Load 建立在 `Common / Commands` 之上，为资源预加载、分阶段初始化与场景切换前的启动流程提供带权重连续进度（`0..1`）的命令基类、多实例加权进度跟踪器，以及纯配置驱动的 DAG 拓扑分阶段编排器。它不包含加载界面 UI，也不自动驱动引擎帧循环。

## 核心入口

| 入口 | 职责 |
| --- | --- |
| `LoadCommand` | 继承自五状态 `Command`，附加有限正数 `weight`、连续进度 `progress`（`0..1`）与展示文案 `statusText` |
| `AsyncLoadCommand` | 将 `Promise` 异步加载任务包装为 `LoadCommand`，提供 `report(progress, statusText?)` 与 `isCanceled()` 钩子 |
| `LoadProgressTracker` | 汇总一批 `LoadCommand` 的加权归一化进度与汇总状态（支持 `new` 独立实例或默认单例） |
| `LoadPipeline` | 按 `dependsOn` 进行 DAG 拓扑分层（检测重复、缺失与环依赖），生成同阶段并发、阶段间串行屏障的命令流 |

## 接入与前置条件

- `LoadCommand` 与 `LoadPipeline` 依赖 `CommandScheduler` 推进，使用前必须先由项目宿主启动并逐帧 `tick(dt)` 驱动 `ModuleManager.getInstance()`（见[模块生命周期](<Common.md#modules>)）。
- 建议显式创建独立的 `new LoadProgressTracker()` 跟踪单次加载批次，避免与旧批次状态串扰；全局默认实例可通过 `LoadProgressTracker.getInstance()` 访问。
- 加载诊断日志受 `LogCategory.Load` 控制，默认关闭（见[分类日志配置](<Log.md>)）。

## 最小示例

```typescript
import {
    AsyncLoadCommand,
    CommandScheduler,
    LoadPipeline,
    LoadProgressTracker,
    ModuleManager,
    ResourceManager,
} from "@hysf/core-cocos";

const modules = ModuleManager.getInstance();
const scheduler = CommandScheduler.getInstance();
modules.start();

const tracker = new LoadProgressTracker();
const { accepted } = LoadPipeline.enqueue(
    [
        {
            id: "bundle",
            command: new AsyncLoadCommand(
                async (report) => {
                    report(0.2, "正在加载资源包...");
                    await ResourceManager.getInstance().loadBundleAsync("game");
                },
                { weight: 2, statusText: "准备资源包", name: "LoadGameBundle" },
            ),
        },
        {
            id: "preloadUi",
            dependsOn: ["bundle"],
            command: new AsyncLoadCommand(
                async () => {
                    await ResourceManager.getInstance().preloadAssetAsync("game", "ui/hud", Prefab);
                },
                { weight: 3, statusText: "预加载界面", name: "PreloadHud" },
            ),
        },
        {
            id: "preloadAudio",
            dependsOn: ["bundle"],
            command: new AsyncLoadCommand(
                async () => {
                    await ResourceManager.getInstance().preloadAssetAsync("game", "audio/bgm", AudioClip);
                },
                { weight: 1, statusText: "预加载音效", name: "PreloadAudio" },
            ),
        },
    ],
    { scheduler, tracker },
);

// 在宿主 update(dt) 中读取进度：
// modules.tick(dt);
// progressBar.progress = tracker.progress;
// statusLabel.string = tracker.statusText;
```

## 生命周期与行为约定

- **权重与进度夹紧**：`LoadCommand` 构造时强制校验 `weight` 为有限正数；`setProgress(v)` 自动夹紧到 `[0, 1]` 并忽略 `NaN` / `Infinity`；进入 `Succeeded` 时自动将 `progress` 置为 `1`。
- **拓扑分层与阶段屏障**：`LoadPipeline.buildStages(steps)` 按 `dependsOn` 划分串行阶段；同一阶段内的多个 `LoadCommand` 作为并发子命令共同推进，全部成功后才会启动下一阶段。
- **失败传播与终态一致性**：某阶段中任一步骤失败时，会取消同阶段剩余并发步骤及所有尚未启动的后续阶段与步骤，`tracker.isFinished` 与 `tracker.isFailed` 立即为 `true`，`tracker.firstFailure` 记录首个失败原因，`tracker.statusText` 优先展示错误信息。
- **未启动保护**：若 `CommandScheduler` 尚未启动，`LoadPipeline.enqueue(...)` 会先完成 DAG 依赖校验，随后返回 `accepted: false`，且不会把步骤写入 `tracker`。

## 边界与限制

- `LoadPipeline` 仅做配置级依赖编排，不负责自动重试、弱网降级或具体资源释放；资源释放仍由调用方通过 `ResourceHandle.dispose()` 管理。
- `LoadProgressTracker.reset()` 只清空当前统计列表，**不会**取消仍在 `CommandScheduler` 中执行的命令；若要中止批次，应停止调度器或由命令自身进入失败/取消态。
- `SwitchSceneCommand` 位于 [Resource](<Resource.md#switch-scene>) 模块且继承自普通 `Command`，不自动登记加载权重；如需纳入进度条，请用 `AsyncLoadCommand` 包装。
