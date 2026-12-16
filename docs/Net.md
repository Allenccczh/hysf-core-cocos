[返回包首页](<../README.md>)

# Net：轻量 HTTP 文本与 JSON 请求

## 作用与边界

Net 模块提供零业务耦合的轻量 HTTP 请求工具 `HttpTextRequester` 与 `HttpJsonRequester`，支持超时控制、自动重试、重试间隔与 `CoreLog`（`LogCategory.Net`）诊断输出，适合拉取远端配置文件（如 `initConfig` / `PlatformManager.init` 返回的 `configUrl`）或作为业务短连接层的底层传输。

`ShortConnect` 提供游戏服统一短连接，接入方配置根地址并处理界面提示。平台凭证兑换见 [Login](Login.md)。

## 最小使用示例

```typescript
import { HttpJsonRequester, PLATFORM_TYPE, PlatformManager } from "@hysf/core-cocos";

interface RemoteGameConfig {
    serverUrl: string;
    reviewMode?: boolean;
}

export async function fetchRemoteConfig(): Promise<RemoteGameConfig> {
    const { configUrl } = PlatformManager.getInstance().init({
        getConfigUrl: (platform) => `https://example.com/config/${PLATFORM_TYPE[platform]}.json`,
    });

    return await HttpJsonRequester.requestJson<RemoteGameConfig>(configUrl, {
        method: "GET",
        timeoutMs: 8000,
        retryCount: 2,
        retryIntervalMs: 500,
    });
}
```

## 公共 API 速查

| 入口 | 用途 |
| --- | --- |
| `HttpTextRequester.requestText(url, options?)` | 发起 HTTP 请求并返回响应文本 `Promise<string>` |
| `HttpJsonRequester.requestJson<T>(url, options?)` | 调用 `requestText` 并解析 JSON，解析失败时附带 URL 抛出明确错误 |
| `HttpRequestTimeoutError` | 单次请求超时错误类型 |

### `HttpRequestOptions` 可选项

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `method` | `"GET"` | 支持 `"GET"` / `"POST"` / `"PUT"` / `"DELETE"` |
| `timeoutMs` | `8000` | 单次请求超时（毫秒） |
| `retryCount` | `2` | 失败后额外重试次数（`0` 表示不重试） |
| `retryIntervalMs` | `0` | 传输失败后的重试延迟（毫秒） |
| `delayAfterTimeout` | `false` | 设为 true 时超时也等待 retryIntervalMs，否则立即重试 |
| `signal` | 无 | 接受 AbortSignal 或包内 RequestController，取消在途请求和等待中的重试 |
| `headers` | `{}` | 自定义请求头键值对 |
| `body` | `null` | 请求体字符串 |
| `withCredentials` | `false` | 跨域请求是否携带凭据 |
| `requestLogger` | 无 | 可选的额外请求日志回调（异常被内部隔离） |

## 游戏服短连接

调用 `ShortConnect.initialize(serverUrl)` 设置根地址。业务接口扩展 `BaseAck`。以下两种调用方式任选一种。

```typescript
import { ShortConnect, ShortConnectError } from "@hysf/core-cocos";
import type { LoginAck } from "@hysf/core-cocos";

const request = { accountName, platform: 1 };
ShortConnect.sendRequest<LoginAck>(request, ack => {
    if (ack.code !== 0) {
        handleError(ack.code, ack.msg);
        return;
    }
    handlePlayer(ack.data?.id);
}, "/sc_login", true);
```

```typescript
try {
    const ack = await ShortConnect.sendRequestAsync<LoginAck>(request, "/sc_login", true);
    handlePlayer(ack.data?.id);
} catch (error) {
    if (!(error instanceof ShortConnectError)) throw error;
    handleError(error.code, error.message);
}
```

| 请求 | 单次超时 | 额外重试 |
|---|---:|---:|
| 通用 HTTP | 8 秒 | 2 |
| Portal | 10 秒 | 0 |
| 游戏服默认 | 5 秒 | 0 |
| 游戏服开启 `needRetry` | 5 秒 | 4 |
| [云存档上传](Save.md) | 5 秒 | 3，每次间隔 2 秒 |

只有网络失败、超时或非 2xx 才按配置重试，耗尽后抛出最后一次原始异常。仅对可重复执行的操作开启重试。参数错误、主动取消、解析错误、业务错误及回调异常均不会重发。短连接发送 JSON POST，需要顶层整数 `code`，可选 `msg`。Portal 和游戏服的 `code`、游戏服登录成功的 `data.id` 必须是有符号 32 位整数，不接受小数或指数写法。普通 HTTP 配置下载无需这些字段。

| 情况 | `sendRequest` | `sendRequestAsync` |
|---|---|---|
| `code == 0` | 回调一次 | 返回响应 |
| 非零业务码，包括负数 | 回调原响应，业务检查 `code` 和 `msg` | 抛出业务异常 |
| 网络耗尽重试、解析或协议异常 | 记录错误，不调用回调 | 抛出相应异常 |

回调传 `null` 仍会发送请求，失败由底层记录。回调自身异常只记录一次。需要对网络失败展示 UI 时使用异步入口捕获异常。

## 生命周期、失败与排错

- **小游戏域名白名单**：在微信／抖音／快手／B 站小游戏真机上发起请求前，必须在对应渠道后台配置合法 request 域名。
- **JSON 解析失败**：当服务端返回空文本、HTML 错误页或非法 JSON 时，`requestJson` 会抛出 `Failed to parse JSON from "<url>": ...`，方便快速区分网络失败与内容格式异常。
- **排错日志**：请求尝试次数、耗时与失败原因统一经 `CoreLog` 的 `LogCategory.Net` 输出（默认启用）。

## 关联文档

- [Log](<Log.md>)：调整 `LogCategory.Net` 日志开关。
- [AppConfig 与 PlatformType](<AppConfig.md#platform-type>)：按运行平台生成 `configUrl`。
