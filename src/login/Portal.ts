import { requestAck } from "../net/HttpJsonRequester.js";
import type { RequestSignal } from "../net/RequestSignal.js";
import { PLATFORM_TYPE } from "../PlatformType.js";

interface PortalAck {
    code: number;
    message?: string;
    username?: string;
}

// 保留 Portal 返回的业务错误码和消息。
export class PortalError extends Error {
    // 将平台凭证兑换失败的信息交给接入方。
    public constructor(public readonly code: number, message: string) {
        super(message);
        this.name = "PortalError";
    }
}

// 将平台临时凭证兑换为游戏账号。
export class Portal {
    // 按当前渠道发送凭证并解析账号中的平台身份。
    public static async loginAsync(url: string, type: PLATFORM_TYPE, portalAppID: number, code: string, signal?: RequestSignal) {
        const data = type === PLATFORM_TYPE.WECHAT
            ? { portalAppID, chid: 1, subchid: "", code }
            : { portalAppID, code };
        const { ack } = await requestAck<PortalAck>(url, data, 10000, 0, { signal });
        if (ack.code !== 0) {
            throw new PortalError(ack.code, ack.message ?? "");
        }
        const accountName = ack.username;
        if (typeof accountName !== "string" || !/^\d+@\d+@[^@\s]+$/.test(accountName)) {
            throw new Error("Portal 返回的账号格式无效。");
        }
        return { accountName, openID: accountName.split("@")[2] };
    }
}
