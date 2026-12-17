[返回包首页](<../README.md>)

# Record：本地整数记录与周期有效期

## 作用与边界

Record 基于 [LocalStorage](<Common.md#storage>) 与 [TimeAssit](<Common.md#time-assit>)，为本地整数计数提供持久化与可选的日／周／月自动过期机制（例如每日活动次数、关卡尝试次数、累计计数）。

默认仅保存在本地。通过 [SaveManager](Save.md) 开启云同步后，游戏服登录成功会自动合并和上传。业务无需再订阅 `onChange` 重复上报。限次依赖设备时间，不适用于服务端权威校验。

## 业务日志上报

[游戏服登录](Login.md)成功后，调用包入口导出的 `doRecord(reason: string, customReason: string = "", customData: unknown = {})`。业务自行决定上报时机和事件名称。

```typescript
import { doRecord } from "@hysf/core-cocos";

doRecord("LOGIN");
doRecord("STAGE", "startStage", { stageID: 1001, difficulty: 2 });
```

每次调用通过 [ShortConnect](Net.md) 向 `/sc_doRecord` 发送一次 JSON POST。请求包含当前登录的 `playerID`、事件名 `reason`、子类型 `customReason` 和 JSON 字符串 `customData`。直接传入业务对象即可，库调用 `JSON.stringify` 序列化。省略数据或传入 null 时发送 `"{}"`。

上报不读写计数，也不依赖云存档开关。未登录或事件名为空白时会记录警告并跳过。调用不等待回包，失败由 CoreLog 记录，不弹窗、不重试、不补发。

开启 `Record` 分类后，在控制台搜索 `[doRecord]` 可查看上报开始和业务结果。仅当服务端返回 `code=0` 时输出“上报成功”。关闭 `Net` 不影响这些日志。排查传输失败或超时时，开启 `Net` 并查看 `[Core.Net]`。日志不打印 `customData`。

## 最小使用示例

```typescript
import { RecordControl, RecordType } from "@hysf/core-cocos";

const DAILY_ATTEMPTS_KEY = "activityDailyAttempts";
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
| `getLocalValue(key, customKey = "")` | 只读预览，缺失或损坏返回 null，过期返回 0，不创建实例、索引或上传 |
| `onCloudRecordsApplied(listener)` | 首次合并后通知一次，返回退订函数。云端合并不触发本地 onChange |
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

## 协议与合并

无论是否开启同步，主键不得为空白。两段键名均不能包含点号、空字符或以 `$` 开头。customKey 可空，不可为 `value` 或 `deadline`。数值、增量和结果必须为 Int32，截止时间为非负 Int32 秒。传入非法参数会抛错。不迁移不合规旧档。

保留本地存储键和 `value|deadline` 格式。保存或首次读取有效记录时建立索引，重启可补传已索引但尚未访问的记录。未登记且未访问的旧档无法枚举。只读默认值与过期数据不上传。

登录时逐条比较原始值和截止时间。两端相同只确认基准。云端与上次确认完全相同而本地改变时，保留并上传本地。云端已有记录且无基准，或双方都改变时，原地更新已有实例并保存云端快照。云端缺少记录时补传有效本地值。

所有记录共用一条队列，上传到 `/sc_record/updateRecord`，请求的 `custom` 对应 `customKey`。同一 key 应统一使用空或非空 customKey。已有云端结构时只同步匹配的记录，新键首次上传时确定结构。首次上传前本地已混用时两者仅本地保存。

## 生命周期、失败与排错

- **忘记传 `RecordType`**：`increment()` 默认是 `RecordType.Normal`；对日记录省略周期参数会把它改成永久有效。
- **损坏存储自愈**：首次读取若存储内容缺失或格式非法，按 `value = 0, deadline = 0` 恢复，不抛异常。
- **参数顺序**：`reset(deadline, value)` 的第一个参数是 Unix **秒**截止时间（不是毫秒，也不是计数值）。

## 关联文档

- [Common / Storage](<Common.md#storage>)：底层键值持久化边界。
- [Common / TimeAssit](<Common.md#time-assit>)：本地日／周／月边界计算规则。
