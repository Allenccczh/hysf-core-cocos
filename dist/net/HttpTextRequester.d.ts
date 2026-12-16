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
export declare class HttpTransportError extends Error {
    constructor(message: string);
}
export declare class HttpRequestTimeoutError extends Error {
    constructor(message: string);
}
export declare class HttpTextRequester {
    private static readonly DEFAULT_TIMEOUT_MS;
    private static readonly DEFAULT_RETRY_COUNT;
    private static readonly DEFAULT_RETRY_INTERVAL_MS;
    static requestText(url: string, options?: HttpRequestOptions): Promise<string>;
    private static requestWithRetry;
    private static normalizeOptions;
    private static writeLog;
}
export declare function setHttpTransportForTests(transport: HttpTransport | null): void;
