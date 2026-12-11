[返回包首页](<../README.md>)

# Net：轻量 HTTP 文本与 JSON 请求

## 作用与边界

Net 模块提供零业务耦合的轻量 HTTP 请求工具 `HttpTextRequester` 与 `HttpJsonRequester`，支持超时控制、自动重试、重试间隔与 `CoreLog`（`LogCategory.Net`）诊断输出，适合拉取远端配置文件（如 `initConfig` / `PlatformManager.init` 返回的 `configUrl`）或作为业务短连接层的底层传输。

本模块**不**绑定具体项目的服务端域名、登录态、业务错误码约定或 Toast 弹窗提示；项目专属的 `ShortConnect` 应在业务层基于本模块封装。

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
| `retryIntervalMs` | `0` | 非超时失败后的重试延迟（毫秒）；超时失败立即进入下一次重试 |
| `headers` | `{}` | 自定义请求头键值对 |
| `body` | `null` | 请求体字符串 |
| `withCredentials` | `false` | 跨域请求是否携带凭据 |
| `requestLogger` | 无 | 可选的额外请求日志回调（异常被内部隔离） |

## 生命周期、失败与排错

- **小游戏域名白名单**：在微信／抖音／快手／B 站小游戏真机上发起请求前，必须在对应渠道后台配置合法 request 域名。
- **JSON 解析失败**：当服务端返回空文本、HTML 错误页或非法 JSON 时，`requestJson` 会抛出 `Failed to parse JSON from "<url>": ...`，方便快速区分网络失败与内容格式异常。
- **排错日志**：请求尝试次数、耗时与失败原因统一经 `CoreLog` 的 `LogCategory.Net` 输出（默认启用）。

## 关联文档

- [Log](<Log.md>)：调整 `LogCategory.Net` 日志开关。
- [AppConfig 与 PlatformType](<AppConfig.md#platform-type>)：按运行平台生成 `configUrl`。
