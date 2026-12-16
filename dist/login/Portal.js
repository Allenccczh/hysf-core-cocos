var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { requestAck } from "../net/HttpJsonRequester.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
// 保留 Portal 返回的业务错误码和消息。
export class PortalError extends Error {
    // 将平台凭证兑换失败的信息交给接入方。
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = "PortalError";
    }
}
// 将平台临时凭证兑换为游戏账号。
export class Portal {
    // 按当前渠道发送凭证并解析账号中的平台身份。
    static loginAsync(url, type, portalAppID, code, signal) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const data = type === PLATFORM_TYPE.WECHAT
                ? { portalAppID, chid: 1, subchid: "", code }
                : { portalAppID, code };
            const { ack } = yield requestAck(url, data, 10000, 0, { signal });
            if (ack.code !== 0) {
                throw new PortalError(ack.code, (_a = ack.message) !== null && _a !== void 0 ? _a : "");
            }
            const accountName = ack.username;
            if (typeof accountName !== "string" || !/^\d+@\d+@[^@\s]+$/.test(accountName)) {
                throw new Error("Portal 返回的账号格式无效。");
            }
            return { accountName, openID: accountName.split("@")[2] };
        });
    }
}
