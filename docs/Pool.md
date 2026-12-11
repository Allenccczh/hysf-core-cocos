[返回包首页](<../README.md>)

# Pool：Prefab 节点实例池

Pool 提供独立的 `NodePool` 实例池，用于复用高频创建与销毁的 Cocos `Node` 实例（如特效、飘字、子弹、列表项）。它仅借用外部已加载的 `Prefab` 模板，**不负责**资源加载、句柄引用计数或 `AssetManager.Bundle` 释放。

业务若希望由框架同时管理 Prefab 生命周期与对象池，请优先使用 [ResourceManager 托管节点池](<Resource.md#managed-pool>)。

## 核心入口

| 入口 | 职责 |
| --- | --- |
| `NodePool` | 单个 `Prefab` 的节点实例池，支持预热、借出、归还、关闭与异常销毁补偿 |
| `NodePoolOptions` | 池配置：`capacity`（正整数空闲上限）、可选 `onAcquire(node)` 与 `onRelease(node)` 生命周期回调 |

## 接入与前置条件

- 调用方需在 `NodePool` 存活期间持续持有对应的 `Prefab` 模板（例如通过 `ResourceHandle<Prefab>`）；必须在池关闭且所有活动节点处理完毕后再释放该 `Prefab`。
- `capacity` 限制**空闲缓存数量上限**，不限制同时借出的活动实例数量；超出容量的归还节点会被自动销毁。
- 对象池诊断日志受 `LogCategory.Pool` 控制，默认关闭（见[分类日志配置](<Log.md>)）。

## 最小示例

```typescript
import { NodePool, ResourceManager } from "@hysf/core-cocos";

const prefabHandle = await ResourceManager.getInstance().getPrefabAsync("game", "prefabs/bullet");
const pool = new NodePool(prefabHandle.asset, {
    capacity: 16,
    onAcquire: (node) => {
        node.setPosition(0, 0, 0);
    },
    onRelease: (node) => {
        // 清理临时状态或停止动画
    },
});

pool.prewarm(8);

const bullet = pool.acquire(bulletLayer);
// 使用结束后归还：
pool.release(bullet);

// 不再需要该池时关闭并释放 Prefab 句柄（确认 activeCount === 0）：
pool.beginShutdown();
prefabHandle.dispose();
```

## 生命周期与行为约定

- **预热语义**：`prewarm(targetCount)` 将空闲缓存补足到 `targetCount`（`0..capacity`）；预热生成的节点处于未挂载且 `active = false` 状态，**不触发** `onAcquire` 或 `onRelease`。
- **借出与失效清理**：`acquire(parent?)` 优先弹出空闲实例，自动跳过外部意外失效的节点；挂入 `parent` 后置 `active = true` 并调用 `onAcquire`。若 `onAcquire` 抛出异常，池会自动移出活动集合、脱离父节点并销毁该节点，随后重新抛出异常。
- **归还与容错**：`release(node)` 仅接受本池当前活动集合中的节点（未知或重复归还返回 `false`）。无论 `onRelease` 是否抛错，节点都会在 `finally` 中脱离父节点、置 `active = false`，并按当前空闲数与关闭状态决定缓存或销毁。
- **延迟关闭**：`beginShutdown()` 立即销毁所有空闲节点并拒绝新的 `acquire` / `prewarm`；仍在活动中的节点在后续 `release` 时会被直接销毁而不再回池。
- **外部销毁补偿**：若活动节点被外部代码（如父场景切换）直接销毁，可调用 `forgetDestroyedActive(node)` 解除跟踪（不触发 `onRelease`）。

## 边界与限制

- `NodePool` 只负责单节点级别的复用，不自动重置自定义组件字段、Tween、粒子或物理速度；这些状态请在 `onAcquire` / `onRelease` 中显式清理。
- 业务使用 `ResourceManager.registerNodePool` 时，不要再绕过 `ResourceManager` 直接操作底层池；统一使用 `getNodeAsync` / `releaseNode`。
