import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface HttpRequestOptions {
    /** 单次请求超时时间（毫秒），默认 8000。 */
    timeoutMs?: number;
    /** 失败后的重试次数（不含首次请求），默认 2。 */
    retryCount?: number;
    /** 非超时失败后的重试间隔（毫秒），默认 0。 */
    retryIntervalMs?: number;
    /** 可选的外部请求日志回调。 */
    requestLogger?: (message: string) => void;
    /** HTTP 请求方法，默认 GET。 */
    method?: HttpMethod;
    /** 自定义请求头。 */
    headers?: Record<string, string>;
    /** 请求体文本。 */
    body?: string | null;
    /** 是否携带凭据，默认 false。 */
    withCredentials?: boolean;
}

export interface NormalizedHttpRequestOptions {
    readonly timeoutMs: number;
    readonly retryCount: number;
    readonly retryIntervalMs: number;
    readonly requestLogger: (message: string) => void;
    readonly method: HttpMethod;
    readonly headers: Record<string, string>;
    readonly body: string | null;
    readonly withCredentials: boolean;
}

export type HttpTransport = (url: string, options: NormalizedHttpRequestOptions) => Promise<string>;

export class HttpRequestTimeoutError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = "HttpRequestTimeoutError";
    }
}

interface XhrLike {
    status: number;
    statusText: string;
    responseType: string;
    responseText: string;
    timeout: number;
    withCredentials: boolean;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    ontimeout: (() => void) | null;
    onabort: (() => void) | null;
    open(method: string, url: string, async: boolean): void;
    setRequestHeader(name: string, value: string): void;
    send(body?: string | null): void;
}

type XhrConstructor = new () => XhrLike;

let m_transportOverride: HttpTransport | null = null;

// 使用 XMLHttpRequest 执行单次文本请求，兼容浏览器与小游戏宿主适配器。
function defaultXhrTransport(url: string, options: NormalizedHttpRequestOptions): Promise<string> {
    const XhrCtor = (globalThis as { XMLHttpRequest?: XhrConstructor }).XMLHttpRequest;
    if (!XhrCtor) {
        return Promise.reject(new Error("XMLHttpRequest is unavailable in the current runtime."));
    }

    return new Promise<string>((resolve, reject) => {
        const xhr = new XhrCtor();
        xhr.open(options.method, url, true);
        xhr.responseType = "text";
        xhr.timeout = options.timeoutMs;
        xhr.withCredentials = options.withCredentials;

        for (const key of Object.keys(options.headers)) {
            xhr.setRequestHeader(key, options.headers[key]);
        }

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(xhr.responseText ?? "");
            } else {
                reject(new Error(`HTTP ${xhr.status} ${xhr.statusText}`.trim()));
            }
        };
        xhr.onerror = () => reject(new Error("Network request failed"));
        xhr.ontimeout = () => reject(new HttpRequestTimeoutError(`Request timed out after ${options.timeoutMs} ms`));
        xhr.onabort = () => reject(new Error("Request aborted"));

        xhr.send(options.body);
    });
}

// 提供带超时、重试与诊断日志的轻量 HTTP 文本请求工具。
export class HttpTextRequester {
    private static readonly DEFAULT_TIMEOUT_MS = 8000;
    private static readonly DEFAULT_RETRY_COUNT = 2;
    private static readonly DEFAULT_RETRY_INTERVAL_MS = 0;

    // 发起 HTTP 请求并返回文本响应，失败时按配置自动重试。
    public static requestText(url: string, options?: HttpRequestOptions): Promise<string> {
        if (typeof url !== "string" || url.trim().length === 0) {
            return Promise.reject(new Error("Request URL must not be empty or whitespace."));
        }
        const resolved = this.normalizeOptions(options);
        return this.requestWithRetry(url, resolved);
    }

    private static async requestWithRetry(url: string, options: NormalizedHttpRequestOptions): Promise<string> {
        let lastError: Error | null = null;
        const totalAttempts = options.retryCount + 1;
        const transport = m_transportOverride ?? defaultXhrTransport;

        for (let attempt = 0; attempt <= options.retryCount; attempt++) {
            const attemptNumber = attempt + 1;
            const startedAt = Date.now();
            this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} start, url:${url}`, false);

            try {
                const text = await transport(url, options);
                this.writeLog(
                    options,
                    `request attempt ${attemptNumber}/${totalAttempts} success, costMs:${Date.now() - startedAt}, url:${url}`,
                    false,
                );
                return text;
            } catch (error) {
                lastError = error instanceof Error ? error : new Error(String(error));
                const isTimeout = lastError instanceof HttpRequestTimeoutError;
                const failureType = isTimeout ? "timeout" : "failed";
                this.writeLog(
                    options,
                    `request attempt ${attemptNumber}/${totalAttempts} ${failureType}, costMs:${Date.now() - startedAt}, url:${url}, error:${lastError.message}`,
                    true,
                );

                if (attempt + 1 > options.retryCount) {
                    continue;
                }

                const retryDelayMs = isTimeout ? 0 : options.retryIntervalMs;
                const retryTiming = retryDelayMs > 0 ? `in ${retryDelayMs}ms` : "immediately";
                this.writeLog(options, `request retry ${attemptNumber + 1}/${totalAttempts} ${retryTiming}, url:${url}`, false);
                if (retryDelayMs > 0) {
                    await new Promise<void>((resolve) => setTimeout(resolve, retryDelayMs));
                }
            }
        }

        const exhaustedMessage = `Request failed after ${totalAttempts} attempt(s): ${url}. ${lastError?.message ?? ""}`.trim();
        this.writeLog(options, exhaustedMessage, true);
        throw new Error(exhaustedMessage);
    }

    private static normalizeOptions(options?: HttpRequestOptions): NormalizedHttpRequestOptions {
        const timeoutMs = options?.timeoutMs ?? this.DEFAULT_TIMEOUT_MS;
        const retryCount = options?.retryCount ?? this.DEFAULT_RETRY_COUNT;
        const retryIntervalMs = options?.retryIntervalMs ?? this.DEFAULT_RETRY_INTERVAL_MS;
        return {
            timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : this.DEFAULT_TIMEOUT_MS,
            retryCount: Number.isFinite(retryCount) ? Math.max(0, Math.floor(retryCount)) : this.DEFAULT_RETRY_COUNT,
            retryIntervalMs: Number.isFinite(retryIntervalMs) ? Math.max(0, retryIntervalMs) : this.DEFAULT_RETRY_INTERVAL_MS,
            requestLogger: options?.requestLogger ?? (() => {}),
            method: options?.method ?? "GET",
            headers: options?.headers ? { ...options.headers } : {},
            body: options?.body ?? null,
            withCredentials: options?.withCredentials ?? false,
        };
    }

    private static writeLog(options: NormalizedHttpRequestOptions, message: string, isWarning: boolean): void {
        if (isWarning) {
            CoreLog.warn(LogCategory.Net, `[Core.Net] ${message}`);
        } else {
            CoreLog.log(LogCategory.Net, `[Core.Net] ${message}`);
        }
        try {
            options.requestLogger(message);
        } catch {
            // 外部日志回调异常不影响请求主流程。
        }
    }
}

// 仅供内部单元测试替换底层网络传输实现，不从包根导出。
export function setHttpTransportForTests(transport: HttpTransport | null): void {
    m_transportOverride = transport;
}
