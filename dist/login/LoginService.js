var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppConfig } from "../AppConfig.js";
import { ConfigService } from "../config/ConfigService.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { requireInteger } from "../net/HttpJsonRequester.js";
import { checkCanceled, waitForRetry } from "../net/RequestSignal.js";
import { ensureServerInitialized, requestServerSuccess, ShortConnect } from "../net/ShortConnect.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { applyLogin, currentLogin } from "../save/SaveManager.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { readLoginSave } from "./LoginSave.js";
import { PortalLoginService, runPortalLogin } from "./PortalLoginService.js";
const SERVER_PLATFORMS = {
    [PLATFORM_TYPE.WINDOWS]: -1,
    [PLATFORM_TYPE.WEBMOBILE]: -1,
    [PLATFORM_TYPE.WECHAT]: 1,
    [PLATFORM_TYPE.BYTEDANCE]: 66,
    [PLATFORM_TYPE.KUAISHOU]: 88,
    [PLATFORM_TYPE.BILIBILI]: 99,
};
let m_pending = 0;
let m_background;
let m_backgroundSignal;
// 根据账号请求游戏服，仅成功且尚未取消时发布登录身份及存档。
export function runServerLogin(accountName_1) {
    return __awaiter(this, arguments, void 0, function* (accountName, openID = "", signal) {
        var _a;
        if (!(accountName === null || accountName === void 0 ? void 0 : accountName.trim()) || accountName.includes("://")) {
            throw new Error("请输入有效账号，不能使用 URL。");
        }
        const platform = SERVER_PLATFORMS[PlatformManager.getInstance().getPlatform().platformType];
        CoreLog.log(LogCategory.Login, `[LoginService] 请求游戏服登录，platform=${platform}。`);
        m_pending++;
        try {
            const { ack, text } = yield requestServerSuccess({ accountName, platform }, "/sc_login", true, signal);
            checkCanceled(signal);
            const playerID = (_a = ack.data) === null || _a === void 0 ? void 0 : _a.id;
            if (playerID === undefined || playerID <= 0) {
                throw new Error("游戏服未返回有效的 playerID。");
            }
            requireInteger(text, "id", playerID, "data");
            const login = Object.freeze(Object.assign({ accountName, openID, playerID }, readLoginSave(text)));
            CoreLog.log(LogCategory.Login, `[LoginService] 游戏服登录成功，playerID=${playerID}。`);
            applyLogin(login, signal);
            return login;
        }
        finally {
            m_pending--;
        }
    });
}
// 在小游戏缺少 URL 构造器时也能检查协议、主机和端口。
function validateAddress(value, field) {
    const match = /^https?:\/\/(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[\da-f:]+\])(?::(\d{1,5}))?(?:[/?#][^\s\\]*)?$/i.exec(value);
    if (!match || Number(match[1]) > 65535)
        throw new RangeError(`后台登录缺少有效的 ${field}。`);
}
// 只重试未完成的步骤，成功取得的 Portal 身份保留到本次游戏服登录完成。
function runBackground(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g;
        const { signal, debugAccount = "", retryIntervalSeconds = 10 } = options;
        checkCanceled(signal);
        const type = PlatformManager.getInstance().getPlatform().platformType;
        const debug = type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE;
        if (!Number.isFinite(retryIntervalSeconds) || retryIntervalSeconds <= 0)
            throw new RangeError("登录重试间隔必须大于 0。");
        if (debug && (!debugAccount.trim() || debugAccount.includes("://")))
            throw new Error("后台登录需要有效的调试账号。");
        let server = (_b = (_a = options.serverUrl) === null || _a === void 0 ? void 0 : _a.trim()) !== null && _b !== void 0 ? _b : "";
        let portal = (_d = (_c = options.portalUrl) === null || _c === void 0 ? void 0 : _c.trim()) !== null && _d !== void 0 ? _d : "";
        let interactive = (_e = options.interactiveFirstAttempt) !== null && _e !== void 0 ? _e : false;
        let identity;
        let configUrl;
        if (!server || (!debug && !portal)) {
            configUrl = (_f = AppConfig.getAppConfig().configUrl) === null || _f === void 0 ? void 0 : _f.trim();
            if (!configUrl)
                throw new Error("请先配置远程配置地址");
        }
        while (true) {
            checkCanceled(signal);
            try {
                if (configUrl) {
                    const config = yield ConfigService.loadAsync(configUrl, type, signal);
                    checkCanceled(signal);
                    server || (server = config.serverUrl);
                    portal || (portal = config.portalUrl);
                    configUrl = undefined;
                }
                validateAddress(server, "serverUrl");
                if (!debug && !identity) {
                    validateAddress(portal, "portalUrl");
                    const first = interactive;
                    interactive = false;
                    identity = yield runPortalLogin(portal, () => !!(signal === null || signal === void 0 ? void 0 : signal.aborted), first, signal);
                }
                checkCanceled(signal);
                ShortConnect.initialize(server);
                return yield runServerLogin((_g = identity === null || identity === void 0 ? void 0 : identity.accountName) !== null && _g !== void 0 ? _g : debugAccount, identity === null || identity === void 0 ? void 0 : identity.openID, signal);
            }
            catch (error) {
                checkCanceled(signal);
                if (error instanceof RangeError)
                    throw error;
                CoreLog.warn(LogCategory.Login, `[LoginService] 登录未完成，${retryIntervalSeconds} 秒后重试。`, error);
                yield waitForRetry(retryIntervalSeconds * 1000, signal);
            }
        }
    });
}
// 登录游戏服，并提供可选的完整登录与调试快捷入口。
export class LoginService {
    // 最近一次成功登录的身份与只读快照。
    static get currentLogin() {
        return currentLogin;
    }
    // 当前是否已有游戏服登录身份。
    static get isLoggedIn() {
        return currentLogin !== null;
    }
    // 包含后台等待重试及平台取码阶段。
    static get isLoggingIn() {
        return m_pending > 0;
    }
    // 每次运行复用同一个后台任务，失败或取消后可重新启动。
    static startBackgroundLoginAsync(options = {}) {
        if (m_background && !(m_backgroundSignal === null || m_backgroundSignal === void 0 ? void 0 : m_backgroundSignal.aborted))
            return m_background;
        m_backgroundSignal = options.signal;
        m_pending++;
        const task = Promise.resolve().then(() => runBackground(options)).then(result => {
            m_pending--;
            return result;
        }, error => {
            m_pending--;
            if (m_background === task)
                m_background = undefined;
            throw error;
        });
        m_background = task;
        return task;
    }
    // 先兑换平台账号，再使用完整账号登录游戏服。
    static loginAsync(portalUrl) {
        return __awaiter(this, void 0, void 0, function* () {
            ensureServerInitialized();
            m_pending++;
            try {
                const account = yield PortalLoginService.loginAsync(portalUrl);
                return yield this.loginServerAsync(account.accountName, account.openID);
            }
            finally {
                m_pending--;
            }
        });
    }
    // 仅允许桌面和移动浏览器使用调试快捷入口。
    static debugLoginAsync(accountName) {
        return __awaiter(this, void 0, void 0, function* () {
            const type = PlatformManager.getInstance().getPlatform().platformType;
            if (type !== PLATFORM_TYPE.WINDOWS && type !== PLATFORM_TYPE.WEBMOBILE) {
                throw new Error("当前平台不允许调试登录。");
            }
            return this.loginServerAsync(accountName);
        });
    }
    // 只用已有账号登录游戏服，按当前运行平台选择服务端编号。
    static loginServerAsync(accountName, openID = "") {
        return runServerLogin(accountName, openID);
    }
}
