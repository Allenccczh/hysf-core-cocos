var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { checkCanceled, waitFor, waitForRetry } from "./RequestSignal.js";
// 仅网络失败和非 2xx 响应允许与超时一样重试。
export class HttpTransportError extends Error {
    constructor(message) {
        super(message);
        this.name = "HttpTransportError";
    }
}
export class HttpRequestTimeoutError extends Error {
    constructor(message) {
        super(message);
        this.name = "HttpRequestTimeoutError";
    }
}
let m_transportOverride = null;
// 使用 XMLHttpRequest 执行单次文本请求，兼容浏览器与小游戏宿主适配器。
function defaultXhrTransport(url, options) {
    return __awaiter(this, void 0, void 0, function* () {
        const XhrCtor = globalThis.XMLHttpRequest;
        if (!XhrCtor) {
            throw new Error("XMLHttpRequest is unavailable in the current runtime.");
        }
        const xhr = new XhrCtor();
        let timer;
        const request = new Promise((resolve, reject) => {
            xhr.open(options.method, url, true);
            xhr.responseType = "text";
            xhr.timeout = options.timeoutMs;
            xhr.withCredentials = options.withCredentials;
            for (const key of Object.keys(options.headers)) {
                xhr.setRequestHeader(key, options.headers[key]);
            }
            xhr.onload = () => {
                var _a;
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve((_a = xhr.responseText) !== null && _a !== void 0 ? _a : "");
                }
                else {
                    reject(new HttpTransportError(`HTTP ${xhr.status} ${xhr.statusText}`.trim()));
                }
            };
            xhr.onerror = () => reject(new HttpTransportError("Network request failed"));
            xhr.ontimeout = () => reject(new HttpRequestTimeoutError(`Request timed out after ${options.timeoutMs} ms`));
            xhr.onabort = () => reject(new Error("Request aborted"));
            // 部分小游戏适配器不会把 xhr.timeout 转交给宿主。
            timer = setTimeout(() => {
                var _a, _b;
                (_a = xhr.ontimeout) === null || _a === void 0 ? void 0 : _a.call(xhr);
                (_b = xhr.abort) === null || _b === void 0 ? void 0 : _b.call(xhr);
            }, options.timeoutMs);
            xhr.send(options.body);
        });
        try {
            return yield waitFor(request, options.signal, () => { var _a; return (_a = xhr.abort) === null || _a === void 0 ? void 0 : _a.call(xhr); });
        }
        finally {
            clearTimeout(timer);
        }
    });
}
// 提供带超时、重试与诊断日志的轻量 HTTP 文本请求工具。
export class HttpTextRequester {
    // 发起 HTTP 请求并返回文本响应，失败时按配置自动重试。
    static requestText(url, options) {
        if (typeof url !== "string" || url.trim().length === 0) {
            return Promise.reject(new Error("Request URL must not be empty or whitespace."));
        }
        const resolved = this.normalizeOptions(options);
        return this.requestWithRetry(url, resolved);
    }
    static requestWithRetry(url, options) {
        return __awaiter(this, void 0, void 0, function* () {
            const totalAttempts = options.retryCount + 1;
            const transport = m_transportOverride !== null && m_transportOverride !== void 0 ? m_transportOverride : defaultXhrTransport;
            const logUrl = url.split(/[?#]/, 1)[0];
            for (let attempt = 0;; attempt++) {
                checkCanceled(options.signal);
                const attemptNumber = attempt + 1;
                const startedAt = Date.now();
                this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} start, method:${options.method}, url:${logUrl}`, false);
                try {
                    const request = transport(url, options);
                    const text = yield (transport === defaultXhrTransport ? request : waitFor(request, options.signal));
                    checkCanceled(options.signal);
                    this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} success, costMs:${Date.now() - startedAt}, url:${logUrl}`, false);
                    return text;
                }
                catch (error) {
                    const isTimeout = error instanceof HttpRequestTimeoutError;
                    if (!isTimeout && !(error instanceof HttpTransportError)) {
                        throw error;
                    }
                    const failureType = isTimeout ? "timeout" : "failed";
                    this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} ${failureType}, costMs:${Date.now() - startedAt}, url:${logUrl}, error:${error.message}`, true);
                    if (attemptNumber === totalAttempts) {
                        throw error;
                    }
                    const retryDelayMs = isTimeout && !options.delayAfterTimeout ? 0 : options.retryIntervalMs;
                    const retryTiming = retryDelayMs > 0 ? `in ${retryDelayMs}ms` : "immediately";
                    this.writeLog(options, `request retry ${attemptNumber + 1}/${totalAttempts} ${retryTiming}, url:${logUrl}`, false);
                    if (retryDelayMs > 0) {
                        yield waitForRetry(retryDelayMs, options.signal);
                    }
                }
            }
        });
    }
    static normalizeOptions(options) {
        var _a, _b, _c, _d, _e, _f, _g, _h;
        const timeoutMs = (_a = options === null || options === void 0 ? void 0 : options.timeoutMs) !== null && _a !== void 0 ? _a : this.DEFAULT_TIMEOUT_MS;
        const retryCount = (_b = options === null || options === void 0 ? void 0 : options.retryCount) !== null && _b !== void 0 ? _b : this.DEFAULT_RETRY_COUNT;
        const retryIntervalMs = (_c = options === null || options === void 0 ? void 0 : options.retryIntervalMs) !== null && _c !== void 0 ? _c : this.DEFAULT_RETRY_INTERVAL_MS;
        return {
            timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : this.DEFAULT_TIMEOUT_MS,
            retryCount: Number.isFinite(retryCount) ? Math.max(0, Math.floor(retryCount)) : this.DEFAULT_RETRY_COUNT,
            retryIntervalMs: Number.isFinite(retryIntervalMs) ? Math.max(0, retryIntervalMs) : this.DEFAULT_RETRY_INTERVAL_MS,
            delayAfterTimeout: (_d = options === null || options === void 0 ? void 0 : options.delayAfterTimeout) !== null && _d !== void 0 ? _d : false,
            signal: options === null || options === void 0 ? void 0 : options.signal,
            requestLogger: (_e = options === null || options === void 0 ? void 0 : options.requestLogger) !== null && _e !== void 0 ? _e : (() => { }),
            method: (_f = options === null || options === void 0 ? void 0 : options.method) !== null && _f !== void 0 ? _f : "GET",
            headers: (options === null || options === void 0 ? void 0 : options.headers) ? Object.assign({}, options.headers) : {},
            body: (_g = options === null || options === void 0 ? void 0 : options.body) !== null && _g !== void 0 ? _g : null,
            withCredentials: (_h = options === null || options === void 0 ? void 0 : options.withCredentials) !== null && _h !== void 0 ? _h : false,
        };
    }
    static writeLog(options, message, isWarning) {
        if (isWarning) {
            CoreLog.warn(LogCategory.Net, `[Core.Net] ${message}`);
        }
        else {
            CoreLog.log(LogCategory.Net, `[Core.Net] ${message}`);
        }
        try {
            options.requestLogger(message);
        }
        catch (_a) {
            // 外部日志回调异常不影响请求主流程。
        }
    }
}
HttpTextRequester.DEFAULT_TIMEOUT_MS = 8000;
HttpTextRequester.DEFAULT_RETRY_COUNT = 2;
HttpTextRequester.DEFAULT_RETRY_INTERVAL_MS = 0;
// 仅供内部单元测试替换底层网络传输实现，不从包根导出。
export function setHttpTransportForTests(transport) {
    m_transportOverride = transport;
}
