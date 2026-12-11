[返回包首页](<../README.md>)

# Record：本地整数记录与周期有效期

## 作用与边界

Record 基于 [LocalStorage](<Common.md#storage>) 与 [TimeAssit](<Common.md#time-assit>)，为本地整数计数提供持久化与可选的日／周／月自动过期机制（例如每日活动次数、关卡尝试次数、累计计数）。

本模块**不耦合任何服务端接口**、不自动上报网络、不是通用对象存档，也不适用于服务端权威限次或防作弊判断。若业务需要将本地变更同步到游戏服务器，可通过 `RecordControl.getInstance().onChange(...)` 订阅后在业务层自行上报。

## 最小使用示例

```typescript
import { RecordControl, RecordType } from "@hysf/core-cocos";

const DAILY_ATTEMPTS_KEY = "activity.dailyAttempts";
const DAILY_LIMIT = 3;

export function tryConsumeDailyAttempt(activityId: string): boolean {
    const record = RecordControl.getInstance().getRecord(DAILY_ATTEMPTS_KEY, activityId);
    if (record.getValue() >= DAILY_LIMIT) {
        return false;
    }
    // 每次累加都应显式传入预期周期；省略则默认 RecordType.Normal（永久）。
    record.increment(RecordType.Day, 1);
    return true;
}
```

## 公共 API 速查

| 入口 | 用途与约定 |
| --- | --- |
| `RecordControl.getInstance()` | 获取全局唯一的记录控制器单例 |
| `getRecord(key, customKey = "")` | 获取 `key + customKey` 对应的唯一 `CoreRecord` 实例（首次访问从本地存储惰性恢复） |
| `onChange(listener)` | 订阅任意记录发生 `increment` 或 `reset` 后的变更事件，返回退订函数 |
| `CoreRecord.key` / `customKey` | 只读身份键，大小写敏感 |
| `CoreRecord.getValue()` | 未到期或永久有效时返回整数值，到期时返回 `0`（不写回存储、不触发变更事件） |
| `CoreRecord.increment(type = RecordType.Normal, count = 1)` | 有效值（过期按 `0`）加上 `count`，更新对应周期截止时间并立即持久化 |
| `CoreRecord.reset(deadline, value)` | 以新的截止时间（Unix 秒，`0` 表示永久）与整数值完整覆盖并持久化；**第一个参数是 `deadline`，不是 `value`** |

> [!NOTE]
> 类名采用 `CoreRecord` 而非 `Record`，以避免在 TypeScript 中遮蔽全局内置工具类型 `Record<K, V>`。

### `RecordType` 有效期规则

| 枚举值 | 累加后的截止时间 |
| --- | --- |
| `RecordType.Normal` | 永久有效（`deadline = 0`） |
| `RecordType.Day` | 下一个设备本地零点 |
| `RecordType.Week` | 下一个设备本地周一零点 |
| `RecordType.Month` | 下个月首日的设备本地零点 |

## 生命周期、失败与排错

- **忘记传 `RecordType`**：`increment()` 默认是 `RecordType.Normal`；对日记录省略周期参数会把它改成永久有效。
- **损坏存储自愈**：首次读取若存储内容缺失或格式非法，按 `value = 0, deadline = 0` 恢复，不抛异常。
- **参数顺序**：`reset(deadline, value)` 的第一个参数是 Unix **秒**截止时间（不是毫秒，也不是计数值）。

## 关联文档

- [Common / Storage](<Common.md#storage>)：底层键值持久化边界。
- [Common / TimeAssit](<Common.md#time-assit>)：本地日／周／月边界计算规则。
