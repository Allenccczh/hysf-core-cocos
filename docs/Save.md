[返回使用导航](../README.md)

# 云存档与主线关卡

在[平台初始化](QuickStart.md)后设置本次运行的开关。默认关闭，开关本身不登录。沿用已有的[单次登录、登录命令或后台登录](Login.md)即可。

[日志配置](Log.md)中的 `Save` 控制云存档解析、合并与上传结果，`Net` 控制 HTTP 请求和重试明细。关闭日志不改变云存档开关。

```typescript
import { LoginService, RecordControl, SaveManager, StageControl } from "@hysf/core-cocos";

const stages = StageControl.getInstance();
const records = RecordControl.getInstance();
SaveManager.setCloudSaveEnabled(true);
// 仅在选择后台登录时调用，浏览器用调试账号，小游戏从平台取码。
const login = LoginService.startBackgroundLoginAsync({ debugAccount: "tester" });
```

宿主保存并观察登录任务。资源加载可并行执行。登录前的读写立即使用本地档，游戏服登录成功时按最新开关处理。登录后开启则直接使用 `LoginService.currentLogin`。任务完成表示已处理可用的登录快照，待上传内容仍可能在排队。

## 关卡

- `stages.getProgress()` 初始为 1。通过当前最高关后调用 `stages.setProgress(已解锁序号)`，参数为正 Int32，仅更高序号会立即保存。业务维护实际关卡 ID。
- `getCloudProgress()` 返回登录或上传确认的关卡，关闭或不可用时返回 `null`。云端领先时，`onCloudProgressAvailable(listener)` 通知一次，返回退订函数。也可稍后调用 `canRestore()` 查询。
- 游戏自行决定提示和恢复时机。玩家确认后调用 `restoreCloudProgress()`，仅在云端仍领先时返回 `true` 并更新本地。恢复不影响 [Record](Record.md)。
- 上传到 `/sc_stage/updateStage` 时按最近确认的进度判断。落后或追平不发，领先 1 到 50 关可上传，超过 50 只保留本地并告警。

## 记录、队列与关闭

[Record](Record.md) 自动合并。两模块的上传队列互相独立，每个模块按保存顺序串行发送。每次保存都使用当时的值，成功后只确认该次快照。

单次超时 5 秒。传输失败或超时等待 2 秒后再试，最多额外重试 3 次。业务码失败或响应格式错误直接结束当前任务。失败不撤回本地修改，继续下一项。队列只存在内存里，网络恢复不会单独重建已失败的任务。

`SaveManager.isCloudSaveEnabled` 表示开关选择。`setCloudSaveEnabled(false)` 停止上传和重试，清空两条队列，保留登录和本地存档。重复开启不重复合并，同次登录关掉再开沿用最近确认的值，按规则补传本地变化。

设备上的本地存档和同步基准不按账号隔离。换号仍按同样规则合并。服务端没有条件写入，多设备同时操作可能互相覆盖。
