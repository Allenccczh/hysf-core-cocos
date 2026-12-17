import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { LoginService } from "../login/LoginService.js";
import { ShortConnect } from "../net/ShortConnect.js";
// 为当前登录玩家上报一条业务日志，独立于云存档，不等待回包或重试。
export function doRecord(reason, customReason = "", customData = {}) {
    if (typeof reason !== "string" || !reason.trim()) {
        CoreLog.warn(LogCategory.Record, "[doRecord] reason 不能为空，跳过上报。");
        return;
    }
    const login = LoginService.currentLogin;
    if (!login) {
        CoreLog.warn(LogCategory.Record, "[doRecord] 尚未登录游戏服，跳过上报。");
        return;
    }
    let json;
    try {
        json = JSON.stringify(customData !== null && customData !== void 0 ? customData : {});
        if (json === undefined)
            throw new TypeError("customData 无法序列化为 JSON。");
    }
    catch (error) {
        CoreLog.error(LogCategory.Record, "[doRecord] 业务数据序列化失败。", error);
        return;
    }
    const details = `playerID=${login.playerID}, reason=${reason}, customReason=${customReason !== null && customReason !== void 0 ? customReason : ""}`;
    CoreLog.log(LogCategory.Record, `[doRecord] 开始上报，${details}`);
    ShortConnect.sendRequest({
        playerID: login.playerID, reason, customReason: customReason !== null && customReason !== void 0 ? customReason : "", customData: json,
    }, ack => {
        if (ack.code === 0)
            CoreLog.log(LogCategory.Record, `[doRecord] 上报成功，${details}`);
        else
            CoreLog.warn(LogCategory.Record, `[doRecord] 上报失败，code=${ack.code}, ${details}`);
    }, "/sc_doRecord", false);
}
