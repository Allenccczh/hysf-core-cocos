import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { checkCanceled, waitFor, waitForRetry } from "./RequestSignal.js";
import type { RequestSignal } from "./RequestSignal.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface HttpRequestOptions {
    /** 单次请求超时时间（毫秒），默认 8000。 */
    timeoutMs?: number;
    /** 失败后的重试次数（不含首次请求），默认 2。 */
    retryCount?: number;
    /** 非超时失败后的重试间隔（毫秒），默认 0。 */
    retryIntervalMs?: number;
    /** 超时重试是否也等待 retryIntervalMs，默认立即重试。 */
    delayAfterTimeout?: boolean;
    /** 取消当前传输和后续重试。 */
    signal?: RequestSignal;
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
    readonly delayAfterTimeout: boolean;
    readonly signal?: RequestSignal;
    readonly requestLogger: (message: string) => void;
    readonly method: HttpMethod;
    readonly headers: Record<string, string>;
    readonly body: string | null;
    readonly withCredentials: boolean;
}

export type HttpTransport = (url: string, options: NormalizedHttpRequestOptions) => Promise<string>;

// 仅网络失败和非 2xx 响应允许与超时一样重试。
export class HttpTransportError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = "HttpTransportError";
    }
}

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
    abort?(): void;
}

type XhrConstructor = new () => XhrLike;

let m_transportOverride: HttpTransport | null = null;

// 使用 XMLHttpRequest 执行单次文本请求，兼容浏览器与小游戏宿主适配器。
async function defaultXhrTransport(url: string, options: NormalizedHttpRequestOptions): Promise<string> {
    const XhrCtor = (globalThis as { XMLHttpRequest?: XhrConstructor }).XMLHttpRequest;
    if (!XhrCtor) {
        throw new Error("XMLHttpRequest is unavailable in the current runtime.");
    }

    const xhr = new XhrCtor();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const request = new Promise<string>((resolve, reject) => {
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
                reject(new HttpTransportError(`HTTP ${xhr.status} ${xhr.statusText}`.trim()));
            }
        };
        xhr.onerror = () => reject(new HttpTransportError("Network request failed"));
        xhr.ontimeout = () => reject(new HttpRequestTimeoutError(`Request timed out after ${options.timeoutMs} ms`));
        xhr.onabort = () => reject(new Error("Request aborted"));

        // 部分小游戏适配器不会把 xhr.timeout 转交给宿主。
        timer = setTimeout(() => {
            xhr.ontimeout?.();
            xhr.abort?.();
        }, options.timeoutMs);
        xhr.send(options.body);
    });
    try {
        return await waitFor(request, options.signal, () => xhr.abort?.());
    } finally {
        clearTimeout(timer);
    }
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
        const totalAttempts = options.retryCount + 1;
        const transport = m_transportOverride ?? defaultXhrTransport;
        const logUrl = url.split(/[?#]/, 1)[0];

        for (let attempt = 0; ; attempt++) {
            checkCanceled(options.signal);
            const attemptNumber = attempt + 1;
            const startedAt = Date.now();
            this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} start, method:${options.method}, url:${logUrl}`, false);

            try {
                const request = transport(url, options);
                const text = await (transport === defaultXhrTransport ? request : waitFor(request, options.signal));
                checkCanceled(options.signal);
                this.writeLog(
                    options,
                    `request attempt ${attemptNumber}/${totalAttempts} success, costMs:${Date.now() - startedAt}, url:${logUrl}`,
                    false,
                );
                return text;
            } catch (error) {
                const isTimeout = error instanceof HttpRequestTimeoutError;
                if (!isTimeout && !(error instanceof HttpTransportError)) {
                    throw error;
                }
                const failureType = isTimeout ? "timeout" : "failed";
                this.writeLog(
                    options,
                    `request attempt ${attemptNumber}/${totalAttempts} ${failureType}, costMs:${Date.now() - startedAt}, url:${logUrl}, error:${error.message}`,
                    true,
                );

                if (attemptNumber === totalAttempts) {
                    throw error;
                }

                const retryDelayMs = isTimeout && !options.delayAfterTimeout ? 0 : options.retryIntervalMs;
                const retryTiming = retryDelayMs > 0 ? `in ${retryDelayMs}ms` : "immediately";
                this.writeLog(options, `request retry ${attemptNumber + 1}/${totalAttempts} ${retryTiming}, url:${logUrl}`, false);
                if (retryDelayMs > 0) {
                    await waitForRetry(retryDelayMs, options.signal);
                }
            }
        }
    }

    private static normalizeOptions(options?: HttpRequestOptions): NormalizedHttpRequestOptions {
        const timeoutMs = options?.timeoutMs ?? this.DEFAULT_TIMEOUT_MS;
        const retryCount = options?.retryCount ?? this.DEFAULT_RETRY_COUNT;
        const retryIntervalMs = options?.retryIntervalMs ?? this.DEFAULT_RETRY_INTERVAL_MS;
        return {
            timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : this.DEFAULT_TIMEOUT_MS,
            retryCount: Number.isFinite(retryCount) ? Math.max(0, Math.floor(retryCount)) : this.DEFAULT_RETRY_COUNT,
            retryIntervalMs: Number.isFinite(retryIntervalMs) ? Math.max(0, retryIntervalMs) : this.DEFAULT_RETRY_INTERVAL_MS,
            delayAfterTimeout: options?.delayAfterTimeout ?? false,
            signal: options?.signal,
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
