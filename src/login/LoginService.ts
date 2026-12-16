import { AppConfig } from "../AppConfig.js";
import { ConfigService } from "../config/ConfigService.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { requireInteger } from "../net/HttpJsonRequester.js";
import { checkCanceled, waitForRetry } from "../net/RequestSignal.js";
import type { RequestSignal } from "../net/RequestSignal.js";
import { ensureServerInitialized, requestServerSuccess, ShortConnect } from "../net/ShortConnect.js";
import type { BaseAck } from "../net/ShortConnect.js";
import { PLATFORM_TYPE } from "../PlatformType.js";
import { applyLogin, currentLogin } from "../save/SaveManager.js";
import { PlatformManager } from "../sdk/PlatformManager.js";
import { readLoginSave } from "./LoginSave.js";
import type { LoginSave } from "./LoginSave.js";
import { PortalLoginService, runPortalLogin } from "./PortalLoginService.js";
import type { PortalLoginResult } from "./PortalLoginService.js";

export interface LoginAck extends BaseAck {
    data?: {
        id: number;
        isNew?: boolean;
        stage?: number;
        recordList?: Record<string, Record<string, { value: number; deadline: number }>>;
    };
}

export interface LoginResult extends LoginSave {
    readonly accountName: string;
    readonly openID: string;
    readonly playerID: number;
}

export interface BackgroundLoginOptions {
    readonly debugAccount?: string;
    readonly serverUrl?: string;
    readonly portalUrl?: string;
    readonly interactiveFirstAttempt?: boolean;
    readonly retryIntervalSeconds?: number;
    readonly signal?: RequestSignal;
}

const SERVER_PLATFORMS: Record<PLATFORM_TYPE, number> = {
    [PLATFORM_TYPE.WINDOWS]: -1,
    [PLATFORM_TYPE.WEBMOBILE]: -1,
    [PLATFORM_TYPE.WECHAT]: 1,
    [PLATFORM_TYPE.BYTEDANCE]: 66,
    [PLATFORM_TYPE.KUAISHOU]: 88,
    [PLATFORM_TYPE.BILIBILI]: 99,
};

let m_pending = 0;
let m_background: Promise<LoginResult> | undefined;
let m_backgroundSignal: RequestSignal | undefined;

// 根据账号请求游戏服，仅成功且尚未取消时发布登录身份及存档。
export async function runServerLogin(accountName: string, openID = "", signal?: RequestSignal): Promise<LoginResult> {
    if (!accountName?.trim() || accountName.includes("://")) {
        throw new Error("请输入有效账号，不能使用 URL。");
    }
    const platform = SERVER_PLATFORMS[PlatformManager.getInstance().getPlatform().platformType];
    CoreLog.log(LogCategory.Login, `[LoginService] 请求游戏服登录，platform=${platform}。`);
    m_pending++;
    try {
        const { ack, text } = await requestServerSuccess<LoginAck>({ accountName, platform }, "/sc_login", true, signal);
        checkCanceled(signal);
        const playerID = ack.data?.id;
        if (playerID === undefined || playerID <= 0) {
            throw new Error("游戏服未返回有效的 playerID。");
        }
        requireInteger(text, "id", playerID, "data");
        const login = Object.freeze({ accountName, openID, playerID, ...readLoginSave(text) });
        CoreLog.log(LogCategory.Login, `[LoginService] 游戏服登录成功，playerID=${playerID}。`);
        applyLogin(login, signal);
        return login;
    } finally {
        m_pending--;
    }
}

// 在小游戏缺少 URL 构造器时也能检查协议、主机和端口。
function validateAddress(value: string, field: string): void {
    const match = /^https?:\/\/(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[\da-f:]+\])(?::(\d{1,5}))?(?:[/?#][^\s\\]*)?$/i.exec(value);
    if (!match || Number(match[1]) > 65535) throw new RangeError(`后台登录缺少有效的 ${field}。`);
}

// 只重试未完成的步骤，成功取得的 Portal 身份保留到本次游戏服登录完成。
async function runBackground(options: BackgroundLoginOptions): Promise<LoginResult> {
    const { signal, debugAccount = "", retryIntervalSeconds = 10 } = options;
    checkCanceled(signal);
    const type = PlatformManager.getInstance().getPlatform().platformType;
    const debug = type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE;
    if (!Number.isFinite(retryIntervalSeconds) || retryIntervalSeconds <= 0) throw new RangeError("登录重试间隔必须大于 0。");
    if (debug && (!debugAccount.trim() || debugAccount.includes("://"))) throw new Error("后台登录需要有效的调试账号。");
    let server = options.serverUrl?.trim() ?? "";
    let portal = options.portalUrl?.trim() ?? "";
    let interactive = options.interactiveFirstAttempt ?? false;
    let identity: PortalLoginResult | undefined;
    let configUrl: string | undefined;
    if (!server || (!debug && !portal)) {
        configUrl = AppConfig.getAppConfig().configUrl?.trim();
        if (!configUrl) throw new Error("请先配置远程配置地址");
    }
    while (true) {
        checkCanceled(signal);
        try {
            if (configUrl) {
                const config = await ConfigService.loadAsync(configUrl, type, signal);
                checkCanceled(signal);
                server ||= config.serverUrl;
                portal ||= config.portalUrl;
                configUrl = undefined;
            }
            validateAddress(server, "serverUrl");
            if (!debug && !identity) {
                validateAddress(portal, "portalUrl");
                const first = interactive;
                interactive = false;
                identity = await runPortalLogin(portal, () => !!signal?.aborted, first, signal);
            }
            checkCanceled(signal);
            ShortConnect.initialize(server);
            return await runServerLogin(identity?.accountName ?? debugAccount, identity?.openID, signal);
        } catch (error) {
            checkCanceled(signal);
            if (error instanceof RangeError) throw error;
            CoreLog.warn(LogCategory.Login, `[LoginService] 登录未完成，${retryIntervalSeconds} 秒后重试。`, error);
            await waitForRetry(retryIntervalSeconds * 1000, signal);
        }
    }
}

// 登录游戏服，并提供可选的完整登录与调试快捷入口。
export class LoginService {
    // 最近一次成功登录的身份与只读快照。
    public static get currentLogin(): LoginResult | null {
        return currentLogin;
    }

    // 当前是否已有游戏服登录身份。
    public static get isLoggedIn(): boolean {
        return currentLogin !== null;
    }

    // 包含后台等待重试及平台取码阶段。
    public static get isLoggingIn(): boolean {
        return m_pending > 0;
    }

    // 每次运行复用同一个后台任务，失败或取消后可重新启动。
    public static startBackgroundLoginAsync(options: BackgroundLoginOptions = {}): Promise<LoginResult> {
        if (m_background && !m_backgroundSignal?.aborted) return m_background;
        m_backgroundSignal = options.signal;
        m_pending++;
        const task = Promise.resolve().then(() => runBackground(options)).then(result => {
            m_pending--;
            return result;
        }, error => {
            m_pending--;
            if (m_background === task) m_background = undefined;
            throw error;
        });
        m_background = task;
        return task;
    }

    // 先兑换平台账号，再使用完整账号登录游戏服。
    public static async loginAsync(portalUrl: string): Promise<LoginResult> {
        ensureServerInitialized();
        m_pending++;
        try {
            const account = await PortalLoginService.loginAsync(portalUrl);
            return await this.loginServerAsync(account.accountName, account.openID);
        } finally {
            m_pending--;
        }
    }

    // 仅允许桌面和移动浏览器使用调试快捷入口。
    public static async debugLoginAsync(accountName: string): Promise<LoginResult> {
        const type = PlatformManager.getInstance().getPlatform().platformType;
        if (type !== PLATFORM_TYPE.WINDOWS && type !== PLATFORM_TYPE.WEBMOBILE) {
            throw new Error("当前平台不允许调试登录。");
        }
        return this.loginServerAsync(accountName);
    }

    // 只用已有账号登录游戏服，按当前运行平台选择服务端编号。
    public static loginServerAsync(accountName: string, openID = ""): Promise<LoginResult> {
        return runServerLogin(accountName, openID);
    }
}
