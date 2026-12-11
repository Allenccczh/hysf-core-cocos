[返回包首页](<../README.md>)

# Resource：Bundle 资源句柄、托管节点池与场景切换

Resource 提供面向 Cocos Creator 3.8.8 `AssetManager.Bundle` 的统一资源入口：按引用计数发放调用方独占的幂等 `ResourceHandle<T>`、远程图片缓存与释放、统一 `getNodeAsync` / `releaseNode` 节点实例管理、按路径托管的 `NodePool`，以及防重叠的 `Single` 场景切换与命令包装。

## 核心入口

| 入口 | 职责 |
| --- | --- |
| `ResourceManager` | 单例资源管理器，负责 Bundle 加载、资源句柄分发、远程图片、托管节点与场景切换 |
| `ResourceHandle<T>` | 单次资源占用句柄，`dispose()` 幂等，释放后访问 `.asset` 会立即抛出异常 |
| `SwitchSceneCommand` | 继承自普通 `Command` 的场景切换帧命令（见[场景切换与命令](#switch-scene)） |

## 接入与前置条件

- 所有 Bundle 内资源加载均要求提供非空的 `bundleName` 与资源相对路径 `path`。
- `getSpriteFrameAsync` 与 `getTextureAsync` 会自动为未带后缀的路径补齐 `/spriteFrame` 和 `/texture`（已带后缀则保持原样）。
- 资源诊断日志受 `LogCategory.Resource` 控制，托管池日志受 `LogCategory.Pool` 控制，默认均关闭（见[分类日志配置](<Log.md>)）。

## 最小示例

### 1. 获取并释放资源句柄

```typescript
import { ResourceManager } from "@hysf/core-cocos";

const rm = ResourceManager.getInstance();

// 加载 SpriteFrame（自动补齐 /spriteFrame）
const iconHandle = await rm.getSpriteFrameAsync("ui", "icons/coin");
sprite.spriteFrame = iconHandle.asset;

// 加载远程图片（例如玩家头像）
const avatarHandle = await rm.getRemoteSpriteFrameAsync("https://cdn.example.com/avatar.png");
avatarSprite.spriteFrame = avatarHandle.asset;

// 界面关闭或不再使用时幂等释放：
iconHandle.dispose();
avatarHandle.dispose();
```

<a id="managed-pool"></a>

### 2. 统一获取节点与托管节点池

```typescript
import { ResourceManager } from "@hysf/core-cocos";

const rm = ResourceManager.getInstance();

// 可选：为高频节点预先登记托管池（惰性加载 Prefab）
rm.registerNodePool("game", "prefabs/coin", {
    capacity: 20,
    onAcquire: (node) => node.setScale(1, 1, 1),
});
await rm.prewarmNodePoolAsync("game", "prefabs/coin", 10);

// 无论是否注册池，业务统一使用 getNodeAsync / releaseNode：
const coin = await rm.getNodeAsync("game", "prefabs/coin", layerNode);
const popup = await rm.getNodeAsync("ui", "prefabs/popup", uiRoot);

rm.releaseNode(coin);   // 自动归还到托管池
rm.releaseNode(popup);  // 自动销毁节点并释放对应 Prefab 句柄

// 关卡结束时注销托管池（自动等待活动节点归还后再释放 Prefab）
rm.unregisterNodePool("game", "prefabs/coin");
```

<a id="switch-scene"></a>

### 3. 场景预加载、单次切换与命令包装

```typescript
import {
    CommandQueueMode,
    CommandScheduler,
    ResourceManager,
    SwitchSceneCommand,
} from "@hysf/core-cocos";

const rm = ResourceManager.getInstance();
await rm.preloadSceneAsync("Battle", "scenes");

// 方式 A：直接异步切换
await rm.loadSceneAsync("Battle", "scenes");

// 方式 B：放入 CommandScheduler 串行队列（例如在加载流水线之后切换）
CommandScheduler.getInstance().addCommand(
    new SwitchSceneCommand("Battle", "scenes"),
    CommandQueueMode.Sequential,
);
```

## 生命周期与行为约定

- **并发去重与独立句柄**：同一 `bundleName` 或同一 `(bundleName, path, type)` 的并发加载会自动复用在途请求；但每次调用都会获得独立的 `ResourceHandle<T>`，只有该资源的全部句柄都 `dispose()` 后才会触发 `bundle.release(path, type)`。
- **图集自愈**：`getAtlasAsync` 命中缓存时会校验图集及内部 `spriteFrames` / `_spriteFrames` 是否仍然有效；若检测到引擎侧已被回收，会自动淘汰失效缓存并重新加载。静态辅助方法 `ResourceManager.getSpriteFrameFromAtlas(atlas, name)` 在缺失帧时返回 `null` 并记录告警。
- **远程图片释放**：`getRemoteSpriteFrameAsync(url)` 按 URL 共享 `Texture2D` 与 `SpriteFrame`；最后一份句柄释放时自动销毁生成的 `SpriteFrame` 与 `Texture2D`。
- **托管池延迟关闭**：调用 `unregisterNodePool` 或 `clearNodePools` 后，空闲节点立即销毁且不再允许新借出；若仍有活动节点未归还或在途加载未结束，管理器会保留 Prefab 句柄直到全部归还后才最终释放并允许重新注册。
- **场景切换互斥**：`loadSceneAsync` 同一时间只允许一个切换流程；若已有切换正在进行，新请求会直接拒绝。
- **全局清理**：`ResourceManager.getInstance().dispose()` 会归还全部受管节点、注销并释放托管池、释放所有 Bundle 资源与远程图片，并使所有旧句柄立即失效（`isReleased === true`）。

## 边界与限制

- `ResourceHandle<T>` 的释放责任归调用方所有；若长期持有未 `dispose()` 的句柄，对应资源不会被自动释放。
- 在 `director.loadScene` 切换场景前，业务应先归还当前场景内通过 `getNodeAsync` 借出的节点并释放不再需要的句柄，避免旧节点被场景销毁后句柄仍处于占用状态。
- `SwitchSceneCommand` 继承自普通 `Command`，不向 `LoadProgressTracker` 自动上报加载进度权重。
