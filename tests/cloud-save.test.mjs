import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCcMock, sys } from "cc";
import { AppConfig, CommandScheduler, CoreLog, HttpRequestTimeoutError, LogCategory, LoginCommand, LoginService, PlatformManager,
    doRecord, RecordControl, RequestController, SaveManager, ShortConnect, StageControl, TimeAssit } from "../dist/index.js";
import { resetAppConfigForTests } from "../dist/AppConfig.js";
import { resetCommandSchedulerForTests } from "../dist/common/Commands/CommandScheduler.js";
import { setLocalStorageBackendForTests } from "../dist/common/Storage/LocalStorage.js";
import { setHttpTransportForTests } from "../dist/net/HttpTextRequester.js";
import { resetSaveForTests } from "../dist/save/SaveManager.js";
import { resetPlatformManagerForTests } from "../dist/sdk/PlatformManager.js";

const SERVER = "https://game.test";
const STAGE = "/sc_stage/updateStage";
const RECORD = "/sc_record/updateRecord";
const SNAPSHOT = "hysf.record.v1:coins:.synced";
const OK = '{"code":0}';
const STORAGE = new Map();
const REQUESTS = [];
const flush = () => new Promise(resolve => setImmediate(resolve));
const controllers = [];
let data;
let upload;

// 模拟重启，仅保留本地键值。
function restart() {
    resetSaveForTests();
    StageControl.clearInstance();
    RecordControl.clearInstance();
}

// 注入指定登录存档并启动同步。
async function login(stage = 1, recordList = {}) {
    data = { id: 12, stage, recordList };
    SaveManager.setCloudSaveEnabled(true);
    return LoginService.debugLoginAsync("test");
}

// 取得可立即取消的后台登录参数。
function background(options = {}) {
    const controller = new AbortController();
    controllers.push(controller);
    return { serverUrl: SERVER, debugAccount: "test", signal: controller.signal, ...options };
}

describe("CloudSave", () => {
    beforeEach(t => {
        t.mock.method(CoreLog, "log", () => {});
        t.mock.method(CoreLog, "warn", () => {});
        PlatformManager.getInstance().init({ getConfigUrl: () => "" });
        ShortConnect.initialize(SERVER);
        setLocalStorageBackendForTests({
            getItem: key => STORAGE.get(key) ?? null,
            setItem: (key, value) => STORAGE.set(key, value),
            removeItem: key => STORAGE.delete(key),
        });
        data = { id: 12, isNew: true, stage: 1 };
        upload = () => OK;
        setHttpTransportForTests(async (url, options) => {
            if (url === SERVER + "/sc_login") return JSON.stringify({ code: 0, data });
            const request = [url.slice(SERVER.length), JSON.parse(options.body)];
            REQUESTS.push(request);
            return upload(options);
        });
    });

    afterEach(async () => {
        for (const controller of controllers.splice(0)) controller.abort();
        restart();
        await flush();
        resetCommandSchedulerForTests();
        resetPlatformManagerForTests();
        resetAppConfigForTests();
        resetCcMock();
        delete globalThis.tt;
        STORAGE.clear();
        REQUESTS.length = 0;
        setLocalStorageBackendForTests(null);
        setHttpTransportForTests(null);
    });

    it("doRecord 在云存档关闭时也按协议上传业务数据字符串", async () => {
        await LoginService.debugLoginAsync("test");
        assert.equal(SaveManager.isCloudSaveEnabled, false);
        const requests = [];
        setHttpTransportForTests(async (url, options) => {
            requests.push({ url, ...options });
            return OK;
        });
        const extra = { stageID: 1001, extra: { name: '第"一"关\n' } };
        assert.equal(doRecord("LOGIN"), undefined);
        doRecord("STAGE", "startStage", extra);
        doRecord("ADVERT_FINISH", "addEnergy", {});
        await flush();
        const details = "playerID=12, reason=STAGE, customReason=startStage";
        const logs = CoreLog.log.mock.calls.filter(call => call.arguments[0] === LogCategory.Record)
            .map(call => call.arguments[1]);
        assert.ok(CoreLog.log.mock.calls.some(call => call.arguments[0] === LogCategory.Save &&
            call.arguments[1].includes("[SaveManager] 云存档已关闭")));
        assert.deepEqual(logs.filter(line => line?.includes(details)), [
            "[doRecord] 开始上报，" + details,
            "[doRecord] 上报成功，" + details,
        ]);
        for (const request of requests) {
            assert.equal(request.url, SERVER + "/sc_doRecord");
            assert.equal(request.method, "POST");
            assert.equal(request.headers["Content-Type"], "application/json");
        }
        assert.deepEqual(requests.map(request => JSON.parse(request.body)), [
            { playerID: 12, reason: "LOGIN", customReason: "", customData: "{}" },
            { playerID: 12, reason: "STAGE", customReason: "startStage", customData: JSON.stringify(extra) },
            { playerID: 12, reason: "ADVERT_FINISH", customReason: "addEnergy", customData: "{}" },
        ]);
    });

    it("doRecord 跳过未登录、空白事件和不能序列化的数据", async t => {
        const errors = t.mock.method(CoreLog, "error", () => {});
        doRecord("LOGIN");
        await LoginService.debugLoginAsync("test");
        doRecord("  ");
        const cycle = {};
        cycle.self = cycle;
        doRecord("STAGE", "", cycle);
        doRecord("STAGE", "", () => {});
        await flush();
        assert.equal(REQUESTS.length, 0);
        assert.equal(CoreLog.warn.mock.callCount(), 2);
        assert.ok(CoreLog.warn.mock.calls.every(call => call.arguments[0] === LogCategory.Record));
        assert.equal(errors.mock.callCount(), 2);
        assert.ok(errors.mock.calls.every(call => call.arguments[0] === LogCategory.Record));
    });

    it("doRecord 在网络或业务失败后只记录错误，不重发", async t => {
        const errors = t.mock.method(CoreLog, "error", () => {});
        await LoginService.debugLoginAsync("test");
        upload = () => { throw new Error("offline"); };
        doRecord("LOGIN");
        await flush();
        assert.equal(REQUESTS.length, 1);
        assert.equal(errors.mock.callCount(), 1);
        upload = () => '{"code":1}';
        doRecord("STAGE");
        await flush();
        assert.equal(REQUESTS.length, 2);
        assert.ok(CoreLog.warn.mock.calls.some(call =>
            call.arguments[1] === "[doRecord] 上报失败，code=1, playerID=12, reason=STAGE, customReason="));
        assert.ok(!CoreLog.log.mock.calls.some(call => String(call.arguments[1]).includes("[doRecord] 上报成功")));
    });

    it("区分空档、部分无效、重复属性和旧服响应，不把错误记录当成空云端", async () => {
        const rec = RecordControl.getInstance().getRecord("coins");
        rec.reset(0, 4);
        SaveManager.setCloudSaveEnabled(true);
        for (const [fields, stage, count] of [
            ["", null, undefined], [',"stage":1,"isNew":false', 1, 0], [',"stage":0,"recordList":{}', null, 0],
            [',"stage":2,"recordList":[]', 2, undefined], [',"stage":1.0,"isNew":true,"recordList":null', null, undefined],
            [',"stage":4,"recordList":{"a":{"":{"value":1e0,"deadline":0}}}', 4, undefined],
            [',"stage":4,"recordList":{"coins":{"":{"value":9,"deadline":0}},"b":{"c":{"value":0}}}', 4, undefined],
            [',"stage":4,"recordList":{"coins":{"":{"value":9,"deadline":-1}}}', 4, undefined],
            [',"stage":4,"stage":5,"recordList":{}', null, undefined],
        ]) {
            let sent = 0;
            setHttpTransportForTests(async url => {
                if (url.endsWith("/sc_login")) return `{"code":0,"data":{"id":12${fields}}}`;
                sent++;
                return OK;
            });
            const result = await LoginService.debugLoginAsync("test");
            assert.equal(result.stage, stage);
            assert.equal(result.recordList?.length, count);
            assert.equal(rec.getValue(), 4);
            assert.equal(sent, count === 0 ? 1 : 0);
        }
    });

    for (const [local, synced, cloud, value, uploads] of [
        [100,100,100,100,0], [150,100,100,150,1], [100,100,200,200,0], [150,100,200,200,0],
        [150,100,150,150,0], [100,null,200,200,0], [100,null,null,100,1], [null,null,200,200,0], [null,null,null,0,0],
    ]) {
        it(`Record 原地合并，本地 ${local} 基准 ${synced} 云端 ${cloud}`, async () => {
            const control = RecordControl.getInstance();
            const rec = control.getRecord("coins");
            if (local !== null) rec.reset(0, local);
            if (synced !== null) STORAGE.set(SNAPSHOT, synced + "|0");
            let applied = 0;
            let changes = 0;
            control.onCloudRecordsApplied(() => applied++);
            control.onChange(() => changes++);
            await login(1, cloud === null ? {} : { coins: { "": { value: cloud, deadline: 0 } } });
            await flush();
            assert.equal(control.getRecord("coins"), rec);
            assert.deepEqual([rec.getValue(), applied, changes, REQUESTS.length], [value, 1, 0, uploads]);
            assert.equal(STORAGE.get(SNAPSHOT), local === null && cloud === null ? undefined : value + "|0");
            if (uploads) assert.deepEqual(REQUESTS[0], [RECORD, { playerID: 12, key: "coins", custom: "", value, deadline: 0 }]);
        });
    }

    it("读值无副作用，索引在重启后补传未打开的有效记录", async () => {
        const control = RecordControl.getInstance();
        assert.equal(control.getLocalValue("empty"), null);
        control.getRecord("empty");
        assert.equal(STORAGE.size, 0);
        control.getRecord("expired").reset(1, 70);
        control.getRecord("mixed").reset(0, 2);
        control.getRecord("mixed", "a").reset(0, 3);
        control.getRecord("coins").reset(0, 40);
        restart();
        await login();
        await flush();
        assert.deepEqual(REQUESTS.map(([, body]) => body.key), ["coins"]);
        assert.equal(RecordControl.getInstance().getLocalValue("expired"), 0);
        STORAGE.set("hysf.record.v1:old:", "7|0");
        assert.equal(RecordControl.getInstance().getRecord("old").getValue(), 7);
        assert.equal(REQUESTS[1][1].value, 7);
    });

    it("截止时间参与冲突判定，过期原值不复活，出队再次检查到期时间", async t => {
        let now = 100;
        t.mock.method(TimeAssit, "getCurrentTime", () => now);
        const rec = RecordControl.getInstance().getRecord("coins");
        rec.reset(0, 40);
        STORAGE.set(SNAPSHOT, "30|0");
        await login(1, { coins: { "": { value: 30, deadline: 99 } } });
        assert.equal(rec.getValue(), 0);
        rec.increment();
        rec.reset(101, 8);
        now++;
        await flush();
        assert.deepEqual(REQUESTS.map(([, body]) => body.value), [1]);
        assert.equal(STORAGE.get(SNAPSHOT), "1|0");
    });

    it("同 key 采用云端已用结构，新键锁定首个写入，同次登录恢复不改变结构", async () => {
        const control = RecordControl.getInstance();
        await login(1, { group: { a: { value: 10, deadline: 0 } }, coins: { "": { value: 8, deadline: 0 } } });
        control.getRecord("group").increment();
        control.getRecord("group", "b").increment();
        control.getRecord("coins", "a").increment();
        control.getRecord("coins").increment();
        control.getRecord("new", "a");
        control.getRecord("new").increment();
        control.getRecord("new", "a").increment();
        await flush();
        SaveManager.setCloudSaveEnabled(false);
        SaveManager.setCloudSaveEnabled(true);
        await flush();
        assert.deepEqual(REQUESTS.map(([, body]) => [body.key, body.custom]), [["group","b"], ["coins",""], ["new",""]]);
    });

    it("登录后才开关，云端领先只通知，追平后无法恢复，关闭期间本地变更不回滚", async () => {
        data.stage = 20;
        const stage = StageControl.getInstance();
        const coins = RecordControl.getInstance().getRecord("coins");
        let available = 0;
        stage.onCloudProgressAvailable(() => available++);
        const result = await LoginService.debugLoginAsync("test");
        assert.equal(stage.getCloudProgress(), null);
        SaveManager.setCloudSaveEnabled(true);
        SaveManager.setCloudSaveEnabled(true);
        stage.setProgress(19);
        assert.equal(stage.getProgress(), 19);
        assert.equal(stage.restoreCloudProgress(), true);
        assert.equal(stage.restoreCloudProgress(), false);
        assert.equal(REQUESTS.length, 0);
        stage.setProgress(21);
        coins.increment();
        await flush();
        SaveManager.setCloudSaveEnabled(false);
        assert.equal(LoginService.currentLogin, result);
        assert.equal(stage.getCloudProgress(), null);
        coins.increment();
        SaveManager.setCloudSaveEnabled(true);
        assert.equal(stage.getCloudProgress(), 21);
        assert.equal(available, 1);
        assert.deepEqual(REQUESTS.map(([path, body]) => [path, body.stage ?? body.value]), [[STAGE,21],[RECORD,1],[RECORD,2]]);
    });

    it("通知中关闭开关不影响登录，重新开启可继续合并 Record", async () => {
        const stage = StageControl.getInstance();
        const unsubscribe = stage.onCloudProgressAvailable(() => SaveManager.setCloudSaveEnabled(false));
        await login(3, { coins: { "": { value: 8, deadline: 0 } } });
        assert.equal(LoginService.isLoggedIn, true);
        assert.equal(stage.canRestore(), false);
        unsubscribe();
        SaveManager.setCloudSaveEnabled(true);
        assert.equal(RecordControl.getInstance().getLocalValue("coins"), 8);
    });

    for (const success of [true, false]) {
        it(`关卡出队相对最近确认的进度检查 50 关，前项成功=${success}`, async () => {
            await login();
            const stage = StageControl.getInstance();
            upload = () => success ? OK : '{"code":2}';
            stage.setProgress(51);
            stage.setProgress(101);
            stage.setProgress(152);
            stage.setProgress(90);
            await flush();
            assert.deepEqual(REQUESTS.map(([, body]) => body.stage), success ? [51,101] : [51]);
            assert.equal(stage.getCloudProgress(), success ? 101 : 1);
            assert.equal(stage.getProgress(), 152);
        });
    }

    it("两个队列独立，跨键串行且改回旧值仍发，取消后忽略迟到的确认", async () => {
        await login(1, { coins: { "": { value: 1, deadline: 0 } } });
        const stage = StageControl.getInstance();
        const coins = RecordControl.getInstance().getRecord("coins");
        const releases = [];
        upload = () => new Promise(resolve => releases.push(() => resolve(OK)));
        coins.reset(0, 2);
        RecordControl.getInstance().getRecord("other").reset(0, 7);
        coins.reset(0, 1);
        stage.setProgress(3);
        stage.setProgress(4);
        assert.deepEqual(REQUESTS.map(([path]) => path), [RECORD,STAGE]);
        releases[0]();
        await flush();
        assert.equal(STORAGE.get(SNAPSHOT), "2|0");
        releases[2]();
        await flush();
        assert.deepEqual(REQUESTS.map(([, body]) => body.stage ?? body.value), [2,3,7,1]);
        coins.reset(0, 3);
        SaveManager.setCloudSaveEnabled(false);
        releases[1]();
        releases[3]();
        await flush();
        assert.equal(STORAGE.get(SNAPSHOT), "2|0");
        assert.equal(stage.getCloudProgress(), null);
        assert.equal(REQUESTS.length, 4);
    });

    it("超时每次等待 2 秒，重试原值三次，失败不阻塞下项，关闭可取消等待", async t => {
        t.mock.timers.enable({ apis: ["setTimeout"] });
        await login();
        const coins = RecordControl.getInstance().getRecord("coins");
        upload = options => {
            assert.equal(options.timeoutMs, 5000);
            if (REQUESTS.length !== 5) throw new HttpRequestTimeoutError("timeout");
            return OK;
        };
        coins.increment();
        coins.increment();
        await flush();
        for (let i = 1; i <= 3; i++) {
            t.mock.timers.tick(1999);
            await flush();
            assert.equal(REQUESTS.length, i);
            t.mock.timers.tick(1);
            await flush();
        }
        assert.deepEqual(REQUESTS.map(([, body]) => body.value), [1,1,1,1,2]);
        assert.equal(STORAGE.get(SNAPSHOT), "2|0");
        coins.increment();
        await flush();
        SaveManager.setCloudSaveEnabled(false);
        t.mock.timers.tick(2000);
        await flush();
        assert.equal(REQUESTS.length, 6);
    });

    it("单次登录命令取消后迟到的响应不能发布身份或存档", async () => {
        const deferred = Promise.withResolvers();
        setHttpTransportForTests(() => deferred.promise);
        SaveManager.setCloudSaveEnabled(true);
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        scheduler.addCommand(new LoginCommand("test"));
        scheduler.tick(0);
        await flush();
        scheduler.stop();
        deferred.resolve(JSON.stringify({ code: 0, data }));
        await flush();
        assert.equal(LoginService.currentLogin, null);
        assert.equal(StageControl.getInstance().getCloudProgress(), null);
    });

    it("后台任务复用，登录期间按最后一次开关合并，取消可终止正在进行的传输", async () => {
        const deferred = Promise.withResolvers();
        setHttpTransportForTests(() => deferred.promise);
        const task = LoginService.startBackgroundLoginAsync(background());
        assert.equal(LoginService.startBackgroundLoginAsync(), task);
        assert.equal(LoginService.isLoggingIn, true);
        await flush();
        SaveManager.setCloudSaveEnabled(true);
        deferred.resolve(JSON.stringify({ code: 0, data }));
        assert.equal(await task, LoginService.currentLogin);
        assert.equal(LoginService.isLoggingIn, false);
        assert.equal(StageControl.getInstance().getCloudProgress(), 1);
        controllers[0].abort();
        assert.equal(StageControl.getInstance().getCloudProgress(), null);
        setHttpTransportForTests(() => new Promise(() => {}));
        const next = LoginService.startBackgroundLoginAsync(background());
        await flush();
        controllers[1].abort();
        await assert.rejects(next, /取消/);
    });

    it("小游戏用包内控制器取消后台取码后，迟到的 SDK 回调不再登录", async () => {
        sys.platform = "BYTEDANCE_MINI_GAME";
        let complete;
        globalThis.tt = { login: ({ success }) => { complete = success; } };
        AppConfig.register({ gameID: 1, name: "save" });
        AppConfig.setCurrentGameID(1);
        PlatformManager.getInstance().init({ getConfigUrl: () => "" });
        const signal = new RequestController();
        const task = LoginService.startBackgroundLoginAsync({ serverUrl: SERVER, portalUrl: "https://portal.test", signal });
        await flush();
        signal.abort();
        await assert.rejects(task, /取消/);
        complete({ code: "late" });
        await flush();
        assert.equal(REQUESTS.length, 0);
        assert.equal(LoginService.currentLogin, null);
    });

    it("后台 SDK 超时后静默重试，丢弃迟到取码，游戏服失败复用 Portal 身份", async t => {
        t.mock.timers.enable({ apis: ["setTimeout"] });
        sys.platform = "BYTEDANCE_MINI_GAME";
        const calls = [];
        const requests = [];
        globalThis.tt = { login: options => calls.push(options) };
        AppConfig.register({ gameID: 1, name: "save", configUrl: "https://config.test" });
        AppConfig.setCurrentGameID(1);
        PlatformManager.getInstance().init({ getConfigUrl: () => "" });
        setHttpTransportForTests(async url => {
            requests.push(url);
            if (url === "https://config.test") return JSON.stringify({ serverUrl: SERVER, portal_url: "https://portal.test" });
            if (url === "https://portal.test") return '{"code":0,"username":"66@1@user"}';
            return requests.length === 3 ? '{"code":2}' : JSON.stringify({ code: 0, data });
        });
        const task = LoginService.startBackgroundLoginAsync(background({ serverUrl: "", interactiveFirstAttempt: true }));
        await flush();
        assert.equal(calls[0].force, true);
        t.mock.timers.tick(10000);
        await flush();
        t.mock.timers.tick(10000);
        await flush();
        assert.equal(calls[1].force, false);
        calls[0].success({ code: "late" });
        calls[1].success({ code: "fresh" });
        await flush();
        t.mock.timers.tick(10000);
        assert.equal((await task).openID, "user");
        assert.deepEqual(requests, ["https://config.test","https://portal.test",SERVER + "/sc_login",SERVER + "/sc_login"]);
    });
});
