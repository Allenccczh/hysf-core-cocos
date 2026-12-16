import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { requestAck } from "./HttpJsonRequester.js";
import type { RequestSignal } from "./RequestSignal.js";

export interface BaseAck {
    code: number;
    msg?: string;
}

// 保留游戏服返回的业务错误码和消息。
export class ShortConnectError extends Error {
    // 从服务器返回的业务失败响应创建异常。
    public constructor(public readonly code: number, msg: string) {
        super(msg);
        this.name = "ShortConnectError";
    }
}

let m_serverUrl = "";

// 在发起平台登录或游戏请求前检查地址。
export function ensureServerInitialized(): void {
    if (!m_serverUrl) {
        throw new Error("请先调用 ShortConnect.initialize 配置游戏服务器地址。");
    }
}

// 拼接游戏服路径并校验公共响应字段。
async function requestServer<T extends BaseAck>(
    data: object, urlSuffix: string, needRetry: boolean | number, signal?: RequestSignal, retryIntervalMs = 0,
) {
    ensureServerInitialized();
    const url = m_serverUrl + "/" + urlSuffix.replace(/^\/+/, "");
    const retries = typeof needRetry === "number" ? needRetry : needRetry ? 4 : 0;
    return requestAck<T>(url, data, 5000, retries, { signal, retryIntervalMs, delayAfterTimeout: true });
}

// 仅供包内需要校验原始协议字段的调用使用。
export async function requestServerSuccess<T extends BaseAck>(
    data: object, urlSuffix: string, needRetry: boolean | number, signal?: RequestSignal, retryIntervalMs = 0,
) {
    const response = await requestServer<T>(data, urlSuffix, needRetry, signal, retryIntervalMs);
    const { ack } = response;
    if (ack.code !== 0) throw new ShortConnectError(ack.code, ack.msg ?? "");
    return response;
}

// 向当前游戏服务器发送 JSON 短连接请求。
export class ShortConnect {
    // 配置游戏服务器根地址。
    public static initialize(serverUrl: string): void {
        m_serverUrl = serverUrl.trim().replace(/\/+$/, "");
        ensureServerInitialized();
    }

    // 回调接收所有有效业务响应，允许忽略返回值。
    public static sendRequest<T extends BaseAck = any>(
        data: object, callback: ((ack: T) => void) | null, urlSuffix: string, needRetry = false,
    ): void {
        void requestServer<T>(data, urlSuffix, needRetry).then(({ ack }) => {
            if (callback) {
                return callback(ack);
            }
            if (ack.code !== 0) {
                CoreLog.warn(LogCategory.Net, `短连接业务失败，code=${ack.code}`);
            }
        }).catch((error) => CoreLog.error(LogCategory.Net, "短连接请求或回调失败。", error));
    }

    // 仅返回成功响应，业务失败时抛出包含原始错误码的异常。
    public static async sendRequestAsync<T extends BaseAck = any>(
        data: object, urlSuffix: string, needRetry = false,
    ): Promise<T> {
        const { ack } = await requestServerSuccess<T>(data, urlSuffix, needRetry);
        return ack;
    }
}
