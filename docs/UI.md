[返回包首页](<../README.md>)

# UI：界面管理与安全区适配

UI 模块在场景中统一管理界面的异步打开、退场关闭、缓存复用、打开栈与生命周期事件，同时支持 `ResourceManager` Prefab 与场景预置 UI 两条接入路线；`SafeAreaFitter` 是可独立使用的顶部／左右安全区容器适配组件。

本模块不自动创建 Canvas、EventSystem、遮罩层或全局常驻节点；打开栈仅记录管理顺序并把最新打开的界面置为最后 sibling，不自动实现返回键或输入穿透策略。

## 核心入口

| 入口 | 职责 |
| --- | --- |
| `UIBase<TParams>` | 界面根组件基类（`@ccclass("hysf.UIBase")`），提供 `setParameters`、`onOpened`、`onClosingAsync`、`onClosed` |
| `IUIParameterReceiver<TParams>` | 强类型打开参数接收接口 |
| `UIManager` | 场景内唯一界面管理器（`@ccclass("hysf.UIManager")`），提供双路线打开、FIFO 队列、缓存、栈管理与专属 `events` 总线 |
| `UIEventMap` / `UIOpenedEvent` / `UIClosedEvent` | 强类型打开／关闭事件载体 |
| `SafeAreaFitter` | 独立安全区适配组件（`@ccclass("hysf.SafeAreaFitter")`），保留设备顶部与左右安全区、底部贴屏 |

## 接入与前置条件

1. 在业务场景的 Canvas 下准备一个全屏 UI 容器节点，挂载唯一 `UIManager` 组件；打开的界面会成为该节点的直接子节点。
2. 同一场景仅允许一个有效 `UIManager`，第二个实例在 `onLoad` 时会抛出异常；不确定就绪状态时使用 `UIManager.tryGetInstance()`。
3. 每个受管 UI 的根节点必须挂载**恰好一个 `UIBase` 派生组件**，且不要将场景 UI 与 `UIManager` 挂在同一节点。
4. 资源路线依赖 [Resource 模块](<Resource.md>) 与有效 Bundle Prefab；场景路线不经过 `ResourceManager`，也不销毁场景对象。
5. UI 诊断日志受 `LogCategory.UI` 控制（默认开启，见[分类日志配置](<Log.md>)）。

## 最小示例

### 1. 定义带参数与退场动画钩子的界面

```typescript
import { _decorator, Label } from "cc";
import { UIBase } from "@hysf/core-cocos";

const { ccclass, property } = _decorator;

@ccclass("CounterPanel")
export class CounterPanel extends UIBase<number> {
    @property(Label)
    public countLabel: Label | null = null;

    private m_count = 0;

    // 仅保存数据；保证早于 onOpened()，但不保证早于 onLoad()/onEnable()。
    public override setParameters(count: number): void {
        this.m_count = count;
    }

    // 参数已写入且节点激活入栈，在此刷新视图。
    public override onOpened(): void {
        if (this.countLabel) {
            this.countLabel.string = String(this.m_count);
        }
    }

    // 如需播放自定义退场动画（如项目级动效组件），在此等待完成即可。
    public override async onClosingAsync(): Promise<void> {
        // await this.playExitTween();
    }
}
```

### 2. 打开、关闭与监听事件

```typescript
import { UIManager } from "@hysf/core-cocos";
import { CounterPanel } from "./CounterPanel";

const ui = UIManager.getInstance();

// 订阅当前 UIManager 专属事件总线
const offOpened = ui.events.subscribe("opened", ({ key }) => {
    // 响应打开完成事件
});

// 路线一：从 Bundle 打开 Prefab（同 key 正在加载／关闭时返回 null）
const panel = await ui.openAsync({
    bundle: "ui",
    path: "panels/counter",
    params: 10,
    cache: true,
    component: CounterPanel,
});

// 默认关闭并缓存（destroy=false）；传 true 时驱逐并归还 ResourceManager
await ui.closeAsync(UIManager.makeKey("ui", "panels/counter"), false);

// 路线二：同步接管场景预置 UI
const scenePanel = ui.openSceneUI("scene/hud", preplacedHudPanel, 3);
await ui.closeUIAsync(scenePanel, true); // 仅解除记录并停用，不销毁场景节点

offOpened();
```

### 3. SafeAreaFitter 独立适配

将 `SafeAreaFitter` 挂在 Canvas 下代表全屏的容器节点上，把需要避让刘海与状态栏的 UI 放进该容器即可：

- `topPadding`（默认 `0`）：在设备顶部安全区之上额外追加的顶部留白（UI 坐标单位，例如小游戏右上角胶囊避让）。
- 仅避让**顶部、左侧和右侧**，底部留白恒为 `0`（贴屏）；组件会自动获取或添加 `Widget` 并写入对齐参数。
- 启用时立即适配，在 `update()` 中自动响应屏幕旋转、窗口尺寸或 `topPadding` 变化；也可随时调用 `refresh(true)` 主动刷新。

## 生命周期与行为约定

- **打开顺序**：取得或校验实例 → `setParameters(params)`（若传入）→ 挂入 Manager 节点、置于最后 sibling 并激活 → 入栈且 `isOpen = true` → `onOpened()` → 发布 `opened` 事件。
- **关闭顺序**：`await onClosingAsync()` → 提交 `isOpen = false` 并移出打开栈 → 决定是否驱逐（`destroy || !cache`）→ 停用节点 → `onClosed()`（异常仅记录日志，不回滚关闭）→ 发布 `closed` 事件 → 若被驱逐且为资源界面，调用 `ResourceManager.releaseNode(node)`。
- **严格 FIFO 与冲突拒绝**：不同 key 的异步加载按请求顺序严格串行执行，前一个失败不阻断后续请求；同一 key 正在加载或关闭时，再次 `openAsync` / `openSceneUI` 立即返回 `null`（不合并等待）。
- **加载中取消**：对正在排队或加载中的 key 调用 `closeAsync(key)` 会取消该请求；若节点已在途加载，会等待节点返回后立即归还 `ResourceManager`，`openAsync` 返回 `null`。
- **缓存态不是活动关闭目标**：已关闭缓存的界面再次调用 `closeAsync(..., true)` 返回 `false`；如需整体清理可调用 `clearAll(true)`。

## 边界与限制

- 资源 key（默认 `${bundle}:${path}`）与场景 UI key 共用同一个大小写敏感的索引空间，避免重名。
- `UIManager` 不自动调用 `director.addPersistRootNode`，并在 `onDestroy()` 时释放专属 `events` 总线与静态实例槽；不要跨场景复用已销毁 Manager 的事件总线。
- `SafeAreaFitter` 会接管当前节点 `Widget` 的四边对齐属性；请勿在同节点挂载与之冲突的其他布局脚本。
