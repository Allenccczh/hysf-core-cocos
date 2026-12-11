[返回包首页](<../README.md>)

# Common：通用基础能力

Common 提供强类型同步事件总线、帧驱动五状态命令系统、统一模块生命周期、基础单例、本地键值存储与精确本地时间边界计算。它不依赖任何场景节点或业务数据结构，也不自动驱动引擎帧循环。

| 小节 | 解决的问题 | 核心入口 |
| --- | --- | --- |
| [Events](#events) | 强类型同步事件发布、订阅与令牌退订 | `EventBus` / `IEventBus` |
| [Commands](#commands) | 顺序／并发一次性命令、父子命令、失败传播与异步包装 | `Command` / `AsyncCommand` / `CommandScheduler` |
| [Modules](#modules) | 模块正序启动、迟注册推进、失败回滚与反序停止 | `Module` / `ModuleManager` |
| [Singletons](#singletons) | 纯 TypeScript 单例槽与安全引用匹配清理 | `Singleton` |
| [Storage](#storage) | 兼容小游戏与浏览器的基础类型本地键值存储 | `LocalStorage` |
| [TimeAssit](#time-assit) | Unix 秒、设备本地日／周／月重置边界与纯数字格式化 | `TimeAssit` |

<a id="events"></a>

## Events：强类型同步事件总线

`EventBus<TEvents>` 不是全局单例；业务按域自行创建和持有总线实例，订阅者仅负责调用返回的退订函数。

```typescript
import { EventBus } from "@hysf/core-cocos";

interface GameEvents {
    scoreChanged: { score: number };
    paused: void;
}

const bus = new EventBus<GameEvents>();
const unsubscribe = bus.subscribe("scoreChanged", ({ score }) => {
    console.log("最新分数", score);
});
bus.once("paused", () => console.log("首次暂停"));

bus.publish("scoreChanged", { score: 100 });
bus.publish("paused");

unsubscribe();
bus.dispose();
```

- 同一回调订阅两次会生成两份独立登记，释放其中一个退订函数不影响另一个。
- 发布期采用快照遍历，在回调中增删订阅从下一次发布生效。
- `dispose()` 幂等；释放后再调用 `subscribe` 或 `publish` 会抛出异常。

<a id="commands"></a>

## Commands：五状态帧驱动命令

入口为 `CommandScheduler.getInstance()`。它是 `Module` 子类，需先由 `ModuleManager` 启动并逐帧 `tick(dt)` 驱动。`CommandQueueMode.Concurrent` 表示每帧同级共同推进，**不是多线程并行**。

```typescript
import {
    AsyncCommand,
    Command,
    CommandQueueMode,
    CommandScheduler,
    ModuleManager,
} from "@hysf/core-cocos";
import type { CommandContext } from "@hysf/core-cocos";

class WaitSecondsCommand extends Command {
    private m_remaining: number;

    public constructor(seconds: number) {
        super();
        this.m_remaining = seconds;
    }

    protected override onTick(_context: CommandContext, dt: number): boolean {
        this.m_remaining -= dt;
        return this.m_remaining <= 0;
    }
}

const modules = ModuleManager.getInstance();
const scheduler = CommandScheduler.getInstance();
modules.start();

scheduler.addCommand(new WaitSecondsCommand(1), CommandQueueMode.Sequential);
scheduler.addCommand(new AsyncCommand(async () => {
    await Promise.resolve();
}));
```

- 状态流转：`Created` → `Running` → `Succeeded` / `Failed` / `Canceled`；每个命令实例只能被成功入队一次。
- 在 `onStart` / `onTick` 中可通过 `context.enqueue(child, mode)`（或同一调度器的 `addCommand`）挂载子命令；`context` 在回调返回后自动失效。
- `onTick` 返回 `true` 后停止自身 Tick，但仍会等待全部子命令完成后才进入 `Succeeded`。
- 调用 `this.fail(error)` 会将当前命令置为 `Failed` 并取消剩余同级与子命令（不向 `tick` 抛异常）；未捕获异常会在清理后继续向宿主抛出。

<a id="modules"></a>

## Modules：统一模块生命周期

继承 `Module` 的服务在构造时自动登记到 `ModuleManager.getInstance()`。业务项目应只保留**唯一全局宿主**（例如常驻节点组件）驱动 `start()`、`tick(dt)` 和 `stop()`：

- `start()` 按登记顺序启动所有模块；若中途某个模块启动抛错，管理器会自动反序 `stop()` 已成功启动的模块并回到未启动状态。
- 启动后迟登记的模块会在下一次 `tick()` 开头自动启动。
- `stop()` 反序停止全部已启动模块，未启动的待处理模块不会收到 `stop()`。

<a id="singletons"></a>

## Singletons：纯 TS 单例基类

`Singleton` 提供 `getInstance()`、`getExistingInstance()` 和 `clearInstance(expected?)`（传入 `expected` 仅在引用匹配时清空槽位）。

<a id="storage"></a>

## Storage：基础类型本地存储

`LocalStorage` 优先使用 Cocos `sys.localStorage`，回退到浏览器 `localStorage`，适用于少量非敏感数据（不提供加密与云同步）：

- API：`setString/getString`、`setInt/getInt`、`setNumber/getNumber`、`setBool/getBool`、`hasKey`、`deleteKey`。
- 键名不可为空或纯空白；缺键或无法解析时 `get*` 均返回 `null`。

<a id="time-assit"></a>

## TimeAssit：Unix 秒与本地重置边界

周期边界均按**设备本地时区**与系统时钟计算（不适合作为服务端防作弊权威依据）：

| API | 说明 |
| --- | --- |
| `TimeAssit.getCurrentTime()` / `getCurrentTimeMs()` | 当前完整 Unix 秒 / 毫秒 |
| `TimeAssit.getNextResetTime(timeSeconds, hour)` | 严格晚于指定时刻的下一次本地每日重置点（`hour` 范围 `0..24`，`24` 表示次日零点） |
| `TimeAssit.getLastResetTime(timeSeconds, hour)` | 严格早于指定时刻的上一次本地每日重置点 |
| `TimeAssit.getNextWeekStartTime(timeSeconds?)` | 严格晚于指定时刻（默认当前时间）的下一个本地周一零点（Unix 秒） |
| `TimeAssit.getNextMonthStartTime(timeSeconds?)` | 严格晚于指定时刻（默认当前时间）的下个月首日零点（Unix 秒） |
| `TimeAssit.getRemainTime(targetSeconds)` | 目标时刻距当前的剩余秒数 |
| `TimeAssit.formatMMSS` / `formatHHMMSS` / `formatHHMMSSMs` | 纯数字倒计时／时长格式化（无多语言词典耦合） |

## 关联文档

- [Log](<Log.md>)：命令诊断使用 `LogCategory.Command`。
- [Record](<Record.md>)：基于 `LocalStorage` 与 `TimeAssit` 的本地周期整数记录。
