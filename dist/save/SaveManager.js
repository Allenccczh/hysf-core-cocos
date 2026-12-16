import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { RequestController } from "../net/RequestSignal.js";
import { RecordControl } from "../record/RecordControl.js";
import { StageControl } from "../stage/StageControl.js";
export let currentLogin = null;
let m_enabled = false;
let m_lifetime;
let m_sync;
let m_applied = false;
// 停止两条队列，保留本地存档、玩家身份和最近的确认状态。
function stopSync() {
    m_sync === null || m_sync === void 0 ? void 0 : m_sync.abort();
    m_sync = undefined;
}
// 同一次登录只合并一次，恢复时不重放登录快照。
function startSync(login) {
    if (m_sync || (m_lifetime === null || m_lifetime === void 0 ? void 0 : m_lifetime.aborted))
        return;
    const signal = m_sync = new RequestController();
    const session = { playerID: login.playerID, signal };
    const resume = m_applied;
    if (login.stage !== null) {
        StageControl.getInstance().applyLogin(login.stage, session, resume);
    }
    else {
        CoreLog.warn(LogCategory.Stage, "缺少有效的 stage，本次保留本地关卡进度。");
    }
    // 进度通知中允许关闭同步。
    if (signal.aborted)
        return;
    m_applied = true;
    if (login.recordList !== null) {
        RecordControl.getInstance().applyLogin(login.recordList, session, resume);
    }
    else {
        CoreLog.warn(LogCategory.Login, "缺少有效的 recordList，本次保留本地记录。");
    }
    if (login.stage !== null && login.recordList !== null && !signal.aborted) {
        CoreLog.log(LogCategory.Login, `[SaveManager] 云存档${resume ? "同步已恢复" : "加载完成"}，playerID=${login.playerID}。`);
    }
}
// 成功登录后替换会话，旧会话的迟到回包不能确认新玩家的存档。
export function applyLogin(login, lifetime) {
    m_lifetime === null || m_lifetime === void 0 ? void 0 : m_lifetime.removeEventListener("abort", stopSync);
    stopSync();
    m_lifetime = lifetime;
    m_lifetime === null || m_lifetime === void 0 ? void 0 : m_lifetime.addEventListener("abort", stopSync);
    currentLogin = login;
    m_applied = false;
    if (m_enabled)
        startSync(login);
    else
        CoreLog.log(LogCategory.Login, "[SaveManager] 云存档已关闭，跳过本次登录的存档合并。");
}
// 统一控制 Stage 和 Record 的本次运行开关，不主动发起登录。
export class SaveManager {
    // 读取用户选择，不代表已经登录或上传完毕。
    static get isCloudSaveEnabled() {
        return m_enabled;
    }
    // 关闭立即取消同步，开启时复用当前游戏服登录。
    static setCloudSaveEnabled(enabled) {
        if (m_enabled === enabled)
            return;
        m_enabled = enabled;
        if (!enabled)
            stopSync();
        else if (currentLogin)
            startSync(currentLogin);
        else
            CoreLog.log(LogCategory.Login, "[SaveManager] 云存档已开启，等待游戏服登录。");
    }
}
// 模拟重启，仅供内部测试使用。
export function resetSaveForTests() {
    SaveManager.setCloudSaveEnabled(false);
    m_lifetime === null || m_lifetime === void 0 ? void 0 : m_lifetime.removeEventListener("abort", stopSync);
    m_lifetime = undefined;
    currentLogin = null;
    m_applied = false;
}
