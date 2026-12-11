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
export class HttpRequestTimeoutError extends Error {
    constructor(message) {
        super(message);
        this.name = "HttpRequestTimeoutError";
    }
}
let m_transportOverride = null;
// 使用 XMLHttpRequest 执行单次文本请求，兼容浏览器与小游戏宿主适配器。
function defaultXhrTransport(url, options) {
    const XhrCtor = globalThis.XMLHttpRequest;
    if (!XhrCtor) {
        return Promise.reject(new Error("XMLHttpRequest is unavailable in the current runtime."));
    }
    return new Promise((resolve, reject) => {
        const xhr = new XhrCtor();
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
            var _a;
            let lastError = null;
            const totalAttempts = options.retryCount + 1;
            const transport = m_transportOverride !== null && m_transportOverride !== void 0 ? m_transportOverride : defaultXhrTransport;
            for (let attempt = 0; attempt <= options.retryCount; attempt++) {
                const attemptNumber = attempt + 1;
                const startedAt = Date.now();
                this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} start, url:${url}`, false);
                try {
                    const text = yield transport(url, options);
                    this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} success, costMs:${Date.now() - startedAt}, url:${url}`, false);
                    return text;
                }
                catch (error) {
                    lastError = error instanceof Error ? error : new Error(String(error));
                    const isTimeout = lastError instanceof HttpRequestTimeoutError;
                    const failureType = isTimeout ? "timeout" : "failed";
                    this.writeLog(options, `request attempt ${attemptNumber}/${totalAttempts} ${failureType}, costMs:${Date.now() - startedAt}, url:${url}, error:${lastError.message}`, true);
                    if (attempt + 1 > options.retryCount) {
                        continue;
                    }
                    const retryDelayMs = isTimeout ? 0 : options.retryIntervalMs;
                    const retryTiming = retryDelayMs > 0 ? `in ${retryDelayMs}ms` : "immediately";
                    this.writeLog(options, `request retry ${attemptNumber + 1}/${totalAttempts} ${retryTiming}, url:${url}`, false);
                    if (retryDelayMs > 0) {
                        yield new Promise((resolve) => setTimeout(resolve, retryDelayMs));
                    }
                }
            }
            const exhaustedMessage = `Request failed after ${totalAttempts} attempt(s): ${url}. ${(_a = lastError === null || lastError === void 0 ? void 0 : lastError.message) !== null && _a !== void 0 ? _a : ""}`.trim();
            this.writeLog(options, exhaustedMessage, true);
            throw new Error(exhaustedMessage);
        });
    }
    static normalizeOptions(options) {
        var _a, _b, _c, _d, _e, _f, _g;
        const timeoutMs = (_a = options === null || options === void 0 ? void 0 : options.timeoutMs) !== null && _a !== void 0 ? _a : this.DEFAULT_TIMEOUT_MS;
        const retryCount = (_b = options === null || options === void 0 ? void 0 : options.retryCount) !== null && _b !== void 0 ? _b : this.DEFAULT_RETRY_COUNT;
        const retryIntervalMs = (_c = options === null || options === void 0 ? void 0 : options.retryIntervalMs) !== null && _c !== void 0 ? _c : this.DEFAULT_RETRY_INTERVAL_MS;
        return {
            timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : this.DEFAULT_TIMEOUT_MS,
            retryCount: Number.isFinite(retryCount) ? Math.max(0, Math.floor(retryCount)) : this.DEFAULT_RETRY_COUNT,
            retryIntervalMs: Number.isFinite(retryIntervalMs) ? Math.max(0, retryIntervalMs) : this.DEFAULT_RETRY_INTERVAL_MS,
            requestLogger: (_d = options === null || options === void 0 ? void 0 : options.requestLogger) !== null && _d !== void 0 ? _d : (() => { }),
            method: (_e = options === null || options === void 0 ? void 0 : options.method) !== null && _e !== void 0 ? _e : "GET",
            headers: (options === null || options === void 0 ? void 0 : options.headers) ? Object.assign({}, options.headers) : {},
            body: (_f = options === null || options === void 0 ? void 0 : options.body) !== null && _f !== void 0 ? _f : null,
            withCredentials: (_g = options === null || options === void 0 ? void 0 : options.withCredentials) !== null && _g !== void 0 ? _g : false,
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
