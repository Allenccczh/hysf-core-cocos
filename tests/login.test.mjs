import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCcMock, sys } from "cc";
import { resetAppConfigForTests } from "../dist/AppConfig.js";
import { resetCommandSchedulerForTests } from "../dist/common/Commands/CommandScheduler.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { setHttpTransportForTests } from "../dist/net/HttpTextRequester.js";
import { resetPlatformManagerForTests } from "../dist/sdk/PlatformManager.js";
import {
    AppConfig, CommandQueueMode, CommandScheduler, CommandState, CoreLog, LogCategory, LogConfig,
    ConfigCommand, ConfigService, LoadPipeline, PLATFORM_TYPE, PortalLoginCommand,
    LoginCommand, LoginService, PlatformManager, PortalError, ShortConnect, ShortConnectError,
} from "../dist/index.js";

const PORTAL = "https://portal.test/login";
const SERVER = "https://game.test";
const NO_SAVE = { isNew: null, stage: null, recordList: null };
const flush = () => new Promise(resolve => setImmediate(resolve));

// 通过实际平台选择逻辑安装可控的 SDK 登录回调。
function setup(type, code = "temporary") {
    const sdk = { login: ({ success }) => success({ code }) };
    sys.platform = type === "tt" ? "BYTEDANCE_MINI_GAME" : type === "web" ? "MOBILE_BROWSER" : "WECHAT_GAME";
    if (type === "bl") globalThis.window = { bl: sdk };
    if (type === "ks") globalThis.KSGameGlobal = {};
    globalThis[type] = sdk;
    PlatformManager.getInstance().init({ getConfigUrl: () => "" });
}

describe("Login", () => {
    beforeEach(() => {
        CoreLog.configure(LogConfig.createDefault());
        AppConfig.register({ gameID: 1001, name: "Test" });
        AppConfig.setCurrentGameID(1001);
        ShortConnect.initialize(SERVER);
    });

    afterEach(() => {
        resetCommandSchedulerForTests();
        resetPlatformManagerForTests();
        resetAppConfigForTests();
        resetCoreLogForTests();
        resetCcMock();
        setHttpTransportForTests(null);
        for (const key of ["wx", "tt", "ks", "bl", "web", "KSGameGlobal", "window"]) delete globalThis[key];
    });

    for (const [type, channel] of [["wx", 1], ["tt", 66], ["ks", 88], ["bl", 99]]) {
        it(`${type} 平台凭证只交给 Portal，完整账号交给游戏服`, async () => {
            setup(type);
            const accountName = `${channel}@1001@user`;
            const requests = [];
            setHttpTransportForTests(async (url, options) => {
                requests.push([url, JSON.parse(options.body), options.timeoutMs, options.retryCount]);
                return JSON.stringify(url === PORTAL ? { code: 0, username: accountName } : { code: 0, data: { id: 12 } });
            });
            await assert.rejects(LoginService.debugLoginAsync("tester"));
            assert.deepEqual(await LoginService.loginAsync(PORTAL), { accountName, openID: "user", playerID: 12, ...NO_SAVE });
            assert.deepEqual(requests, [
                [PORTAL, { portalAppID: 1001, code: "temporary", ...(type === "wx" ? { chid: 1, subchid: "" } : {}) }, 10000, 0],
                [SERVER + "/sc_login", { accountName, platform: channel }, 5000, 4],
            ]);
        });
    }

    it("凭证为空时不发送任何网络请求", async () => {
        setup("wx", "");
        let sent = false;
        setHttpTransportForTests(async () => { sent = true; return "{}"; });
        await assert.rejects(LoginService.loginAsync(PORTAL));
        assert.equal(sent, false);
    });

    it("Portal 业务失败或账号非法时不访问游戏服", async () => {
        setup("wx");
        const urls = [];
        for (const response of [{ code: -3, message: "denied" }, { username: "1@1001@test" }, { code: 0, username: "invalid" }]) {
            setHttpTransportForTests(async url => { urls.push(url); return JSON.stringify(response); });
            await assert.rejects(LoginService.loginAsync(PORTAL), error => response.code !== -3 ||
                (error instanceof PortalError && error.code === -3 && error.message === "denied"));
        }
        assert.deepEqual(urls, [PORTAL, PORTAL, PORTAL]);
    });

    it("Portal 业务码必须是原始 Int32 整数，异常时不访问游戏服", async () => {
        setup("wx");
        const urls = [];
        for (const code of ["0.0", "0e1", "2147483648", "-2147483649"]) {
            setHttpTransportForTests(async url => {
                urls.push(url);
                return `{"code":${code},"username":"1@1001@test"}`;
            });
            await assert.rejects(LoginService.loginAsync(PORTAL), /整数字段 code/);
        }
        assert.deepEqual(urls, Array(4).fill(PORTAL));
    });

    it("只校验顶层 code 和 data.id，拒绝小数、指数和 Int32 越界", async () => {
        setup("web");
        for (const id of ["1.0", "1e2", "2147483648", "0.000000001e9"]) {
            setHttpTransportForTests(async () => `{"code":0,"id":1,"data":{"other":{"id":1},"id":${id}}}`);
            await assert.rejects(LoginService.debugLoginAsync("tester"), /整数字段 id/);
        }
        setHttpTransportForTests(async () => JSON.stringify({
            msg: '}"code":1,"id":1{', other: [{ code: 1.5, id: 2.5 }],
            data: { stats: { id: 3.5 }, id: 2147483647 }, code: 0,
        }));
        assert.equal((await LoginService.debugLoginAsync("tester")).playerID, 2147483647);
    });

    it("调试账号直连，拒绝无效玩家编号，保留游戏服错误", async () => {
        setup("web");
        const calls = [];
        for (const response of [
            { code: 0 }, { code: 0, data: { id: 0 } }, { code: 0, data: { id: 1.5 } },
            { code: 0, data: { id: "123" } }, { code: 2, msg: "db" },
        ]) {
            setHttpTransportForTests(async (url, { body }) => { calls.push([url, JSON.parse(body)]); return JSON.stringify(response); });
            await assert.rejects(LoginService.debugLoginAsync("tester"), e => response.code === 0 ||
                (e instanceof ShortConnectError && e.code === 2 && e.message === "db"));
        }
        assert.deepEqual(calls, Array(5).fill([SERVER + "/sc_login", { accountName: "tester", platform: -1 }]));
    });

    it("命令成功才公开结果并累计进度，失败不累计", async () => {
        setup("web");
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        for (const code of [0, 1]) {
            setHttpTransportForTests(async () => JSON.stringify({ code, data: { id: 13 } }));
            const command = new LoginCommand("test", 2);
            scheduler.addCommand(command, CommandQueueMode.Sequential);
            scheduler.tick(0);
            assert.equal(command.result, undefined);
            await flush();
            scheduler.tick(0);
            assert.equal(command.state, code ? CommandState.Failed : CommandState.Succeeded);
            assert.equal(command.progress, code ? 0 : 1);
            assert.deepEqual(command.result, code ? undefined : { accountName: "test", openID: "", playerID: 13, ...NO_SAVE });
            if (code) assert.ok(command.failure instanceof ShortConnectError);
        }
    });

    it("取消后迟到的 Portal 响应不再触发游戏登录", async () => {
        setup("wx");
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        const command = new PortalLoginCommand(PORTAL);
        let resolvePortal;
        const urls = [];
        setHttpTransportForTests(url => {
            urls.push(url);
            return new Promise(resolve => { resolvePortal = resolve; });
        });
        scheduler.addCommand(command, CommandQueueMode.Sequential);
        scheduler.tick(0);
        await flush();
        scheduler.stop();
        resolvePortal('{"code":0,"username":"1@1001@test"}');
        await flush();
        assert.deepEqual(urls, [PORTAL]);
        assert.equal(command.state, CommandState.Canceled);
        assert.equal(command.result, undefined);
        assert.equal(command.progress, 0);
    });

    it("配置地址缺失时记录渠道警告，取消登录且不发送请求", async (t) => {
        const warnings = t.mock.method(CoreLog, "warn", () => {});
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        let requests = 0;
        setHttpTransportForTests(async () => { requests++; return "{}"; });
        for (const url of [null, "", "  "]) {
            const config = new ConfigCommand(url, PLATFORM_TYPE.WECHAT);
            const login = new LoginCommand("tester");
            const { tracker } = LoadPipeline.enqueue([
                { id: "config", command: config },
                { id: "login", command: login, dependsOn: ["config"] },
            ]);
            for (let i = 0; i < 8 && !tracker.isFinished; i++) {
                scheduler.tick(0);
                await flush();
            }
            assert.match(tracker.firstFailure.message, /请先配置远程配置地址/);
            assert.equal(config.state, CommandState.Failed);
            assert.equal(login.state, CommandState.Canceled);
            assert.equal(tracker.progress, 0);
        }
        assert.equal(requests, 0);
        assert.equal(warnings.mock.calls.filter(({ arguments: [category, message] }) =>
            category === LogCategory.Config && message.includes("WECHAT 未配置 configUrl")).length, 3);
    });

    it("配置按渠道选择地址，不改变已有服务器或要求初始化平台", async () => {
        const response = { serverUrl: "other", portal_url: "tt", portal_wx_url: "wx", portal_ks_url: "ks", portal_bl_url: "bl" };
        const requests = [];
        setHttpTransportForTests(async (url, options) => {
            requests.push([url, options.method, options.timeoutMs, options.retryCount, options.retryIntervalMs]);
            return JSON.stringify(response);
        });
        for (const [key, expected] of Object.entries({
            WECHAT: "wx", BYTEDANCE: "tt", KUAISHOU: "ks", BILIBILI: "bl", WINDOWS: "", WEBMOBILE: "",
        })) {
            assert.deepEqual(await ConfigService.loadAsync("https://config.test", PLATFORM_TYPE[key]),
                { serverUrl: "other", portalUrl: expected });
        }
        assert.deepEqual(requests, Array(6).fill(["https://config.test", "GET", 2000, 5, 1000]));
        setHttpTransportForTests(async url => {
            assert.equal(url, SERVER + "/check");
            return '{"code":0}';
        });
        await ShortConnect.sendRequestAsync({}, "/check");
    });

    it("单独兑换身份无需游戏服，独立游戏服登录只用已有账号", async () => {
        setup("wx");
        const urls = [];
        assert.throws(() => ShortConnect.initialize(""));
        setHttpTransportForTests(async url => {
            urls.push(url);
            return url === PORTAL ? '{"code":0,"username":"1@1001@user"}' : '{"code":0,"data":{"id":19}}';
        });
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        const portal = new PortalLoginCommand(PORTAL);
        scheduler.addCommand(portal);
        scheduler.tick(0);
        await flush();
        scheduler.tick(0);
        assert.deepEqual(portal.result, { accountName: "1@1001@user", openID: "user" });
        assert.deepEqual(urls, [PORTAL]);
        ShortConnect.initialize(SERVER);
        globalThis.wx.login = () => { throw new Error("重复登录"); };
        await assert.rejects(LoginService.loginServerAsync(PORTAL), /URL/);
        await assert.rejects(LoginService.loginServerAsync("  "));
        const login = new LoginCommand("known", 1, "user");
        scheduler.addCommand(login);
        scheduler.tick(0);
        await flush();
        scheduler.tick(0);
        assert.deepEqual(login.result, { accountName: "known", openID: "user", playerID: 19, ...NO_SAVE });
        assert.deepEqual(urls, [PORTAL, SERVER + "/sc_login"]);
    });

    for (const outcome of ["success", "config", "portal", "provider", "web"]) {
        it(`命令组合及失败终止：${outcome}`, async () => {
            const debug = outcome === "web";
            setup(debug ? "web" : "wx");
            const scheduler = CommandScheduler.getInstance();
            scheduler.start();
            const calls = [];
            let providers = 0;
            if (!debug) globalThis.wx.login = ({ success }) => { calls.push("sdk"); success({ code: "temporary" }); };
            setHttpTransportForTests(async (url, options) => {
                calls.push(url);
                if (url === "config") return outcome === "config" ? "{" : JSON.stringify({ serverUrl: SERVER, portal_wx_url: PORTAL });
                if (url === PORTAL) return outcome === "portal" ? '{"code":-3,"message":"denied"}' : '{"code":0,"username":"1@1001@user"}';
                assert.deepEqual(JSON.parse(options.body), { accountName: debug ? "tester" : "1@1001@user", platform: debug ? -1 : 1 });
                return '{"code":0,"data":{"id":23}}';
            });
            const config = new ConfigCommand("config", debug ? PLATFORM_TYPE.WEBMOBILE : PLATFORM_TYPE.WECHAT);
            const portal = debug ? undefined : PortalLoginCommand.createDeferred(() => {
                providers++;
                if (outcome === "provider") throw new Error("missing url");
                return config.result.portalUrl;
            });
            const login = LoginCommand.createDeferred(() => {
                providers++;
                ShortConnect.initialize(config.result.serverUrl);
                return debug ? { accountName: "tester" } : portal.result;
            });
            const { tracker } = LoadPipeline.enqueue([
                { id: "config", command: config },
                ...(debug ? [] : [{ id: "portal", command: portal, dependsOn: ["config"] }]),
                { id: "login", command: login, dependsOn: [debug ? "config" : "portal"] },
            ]);
            assert.equal(providers, 0);
            assert.deepEqual(calls, []);
            for (let i = 0; i < 8 && !tracker.isFinished; i++) {
                scheduler.tick(0);
                await flush();
            }
            assert.ok(tracker.isFinished);
            const complete = debug || outcome === "success";
            assert.equal(providers, outcome === "config" ? 0 : outcome === "success" ? 2 : 1);
            assert.equal(tracker.isSucceeded, complete);
            assert.deepEqual(calls, ["config", ...(["portal", "success"].includes(outcome) ? ["sdk", PORTAL] : []),
                ...(complete ? [SERVER + "/sc_login"] : [])]);
            if (complete) {
                assert.equal(tracker.progress, 1);
                assert.equal(login.result.playerID, 23);
                assert.equal(login.result.openID, debug ? "" : "user");
            } else {
                assert.equal(login.state, CommandState.Canceled);
                assert.equal(login.result, undefined);
                if (outcome === "portal") assert.ok(tracker.firstFailure instanceof PortalError);
            }
        });
    }

    it("配置取消后忽略迟到结果，后续命令不取参数", async () => {
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        let resolve;
        let called = false;
        setHttpTransportForTests(() => new Promise(done => { resolve = done; }));
        const config = new ConfigCommand("config", PLATFORM_TYPE.WECHAT);
        const portal = PortalLoginCommand.createDeferred(() => { called = true; return PORTAL; });
        LoadPipeline.enqueue([{ id: "cfg", command: config }, { id: "portal", command: portal, dependsOn: ["cfg"] }]);
        scheduler.tick(0);
        await flush();
        scheduler.stop();
        resolve("{}");
        await flush();
        assert.equal(called, false);
        assert.equal(config.result, undefined);
        assert.equal(config.state, CommandState.Canceled);
        assert.equal(portal.state, CommandState.Canceled);
    });
});
