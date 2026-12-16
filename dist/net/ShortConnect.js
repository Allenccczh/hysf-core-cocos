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
import { requestAck } from "./HttpJsonRequester.js";
// 保留游戏服返回的业务错误码和消息。
export class ShortConnectError extends Error {
    // 从服务器返回的业务失败响应创建异常。
    constructor(code, msg) {
        super(msg);
        this.code = code;
        this.name = "ShortConnectError";
    }
}
let m_serverUrl = "";
// 在发起平台登录或游戏请求前检查地址。
export function ensureServerInitialized() {
    if (!m_serverUrl) {
        throw new Error("请先调用 ShortConnect.initialize 配置游戏服务器地址。");
    }
}
// 拼接游戏服路径并校验公共响应字段。
function requestServer(data_1, urlSuffix_1, needRetry_1, signal_1) {
    return __awaiter(this, arguments, void 0, function* (data, urlSuffix, needRetry, signal, retryIntervalMs = 0) {
        ensureServerInitialized();
        const url = m_serverUrl + "/" + urlSuffix.replace(/^\/+/, "");
        const retries = typeof needRetry === "number" ? needRetry : needRetry ? 4 : 0;
        return requestAck(url, data, 5000, retries, { signal, retryIntervalMs, delayAfterTimeout: true });
    });
}
// 仅供包内需要校验原始协议字段的调用使用。
export function requestServerSuccess(data_1, urlSuffix_1, needRetry_1, signal_1) {
    return __awaiter(this, arguments, void 0, function* (data, urlSuffix, needRetry, signal, retryIntervalMs = 0) {
        var _a;
        const response = yield requestServer(data, urlSuffix, needRetry, signal, retryIntervalMs);
        const { ack } = response;
        if (ack.code !== 0)
            throw new ShortConnectError(ack.code, (_a = ack.msg) !== null && _a !== void 0 ? _a : "");
        return response;
    });
}
// 向当前游戏服务器发送 JSON 短连接请求。
export class ShortConnect {
    // 配置游戏服务器根地址。
    static initialize(serverUrl) {
        m_serverUrl = serverUrl.trim().replace(/\/+$/, "");
        ensureServerInitialized();
    }
    // 回调接收所有有效业务响应，允许忽略返回值。
    static sendRequest(data, callback, urlSuffix, needRetry = false) {
        void requestServer(data, urlSuffix, needRetry).then(({ ack }) => {
            if (callback) {
                return callback(ack);
            }
            if (ack.code !== 0) {
                CoreLog.warn(LogCategory.Net, `短连接业务失败，code=${ack.code}`);
            }
        }).catch((error) => CoreLog.error(LogCategory.Net, "短连接请求或回调失败。", error));
    }
    // 仅返回成功响应，业务失败时抛出包含原始错误码的异常。
    static sendRequestAsync(data_1, urlSuffix_1) {
        return __awaiter(this, arguments, void 0, function* (data, urlSuffix, needRetry = false) {
            const { ack } = yield requestServerSuccess(data, urlSuffix, needRetry);
            return ack;
        });
    }
}
