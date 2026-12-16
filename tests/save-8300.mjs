// 单独运行 node --import ./tests/register-cc-mock.mjs tests/save-8300.mjs，仅访问本机测试服。
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { LoginService, PlatformManager, RecordControl, RecordType, SaveManager, ShortConnect, StageControl, TimeAssit } from "../dist/index.js";
import { setLocalStorageBackendForTests } from "../dist/common/Storage/LocalStorage.js";
import { setHttpTransportForTests } from "../dist/net/HttpTextRequester.js";
import { resetSaveForTests } from "../dist/save/SaveManager.js";

const SERVER = "http://127.0.0.1:8300";
const ACCOUNT = "qaSave" + randomUUID().replaceAll("-", "").slice(0, 12);
const STORAGE = new Map();
let lifetime = new AbortController();
let pending = 0;

setLocalStorageBackendForTests({
    setItem: (key, value) => STORAGE.set(key, value),
    getItem: key => STORAGE.get(key) ?? null,
    removeItem: key => STORAGE.delete(key),
});
PlatformManager.getInstance().init({ getConfigUrl: () => "" });
ShortConnect.initialize(SERVER);
setHttpTransportForTests(async (url, options) => {
    assert.equal(new URL(url).origin, SERVER);
    pending++;
    try {
        const response = await fetch(url, {
            method: options.method, headers: options.headers, body: options.body, signal: AbortSignal.timeout(options.timeoutMs),
        });
        assert.equal(response.status, 200);
        return await response.text();
    } finally {
        pending--;
    }
});

// 直接访问同一测试账号，独立于客户端的登录快照和合并逻辑。
async function post(path, data) {
    const response = await fetch(SERVER + path, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    const ack = await response.json();
    assert.equal(ack.code, 0, ack.msg);
    return ack.data;
}

// 等待两条队列完成，在游戏服核验关卡与金币。
async function verify(stage, coins) {
    const end = Date.now() + 15000;
    do {
        await delay(10);
        assert.ok(Date.now() < end, "上传超时");
    } while (pending);
    const data = await post("/sc_login", { accountName: ACCOUNT, platform: -1 });
    assert.equal(data.id, playerID);
    assert.equal(data.stage, stage);
    assert.equal(data.recordList?.coins?.[""]?.value, coins);
    return data.recordList;
}

// 模拟重启会话，只保留此进程内的测试存储。
function restart() {
    lifetime.abort();
    lifetime = new AbortController();
    resetSaveForTests();
    StageControl.clearInstance();
    RecordControl.clearInstance();
}

// 复用当前生命周期内的后台登录。
function start(enabled = true) {
    SaveManager.setCloudSaveEnabled(enabled);
    return LoginService.startBackgroundLoginAsync({
        debugAccount: ACCOUNT, serverUrl: SERVER, signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(20000)]),
    });
}

const first = await LoginService.debugLoginAsync(ACCOUNT);
const { playerID } = first;
assert.deepEqual([first.isNew, first.stage, first.recordList], [true, 1, []]);
console.log("S01 新账号", ACCOUNT, playerID);
const off = start(false);
StageControl.getInstance().setProgress(3);
RecordControl.getInstance().getRecord("coins").reset(0, 100);
await off;
await verify(1, undefined);
restart();
let stage = StageControl.getInstance();
let coins = RecordControl.getInstance().getRecord("coins");
assert.deepEqual([stage.getProgress(), coins.getValue()], [3, 100]);
console.log("S02 关闭同步，本地重载");
const task = start();
assert.equal(task, start());
await task;
await verify(3, 100);
console.log("S03 复用登录并补传");
for (const count of [1, 4, 5]) coins.increment(RecordType.Normal, count);
RecordControl.getInstance().getRecord("reward", "a").increment(RecordType.Day, 3);
RecordControl.getInstance().getRecord("reward", "b").reset(0, 7);
const records = await verify(3, 110);
assert.equal(records.reward.a.value, 3);
assert.equal(records.reward.a.deadline, TimeAssit.getNextResetTime(TimeAssit.getCurrentTime(), 24));
assert.deepEqual(records.reward.b, { value: 7, deadline: 0 });
console.log("S04 连写与不同 custom 的截止时间");
restart();
RecordControl.getInstance().getRecord("coins").increment(RecordType.Normal, 40);
restart();
assert.equal((await start()).recordList.find(item => item.key === "coins").value, 110);
await verify(3, 150);
console.log("S05 重启后补传离线修改");
restart();
coins = RecordControl.getInstance().getRecord("coins");
coins.reset(0, 175);
await post("/sc_record/updateRecord", { playerID, key: "coins", custom: "", value: 220, deadline: 0 });
await post("/sc_stage/updateStage", { playerID, stage: 20 });
stage = StageControl.getInstance();
let available = 0;
let applied = 0;
stage.onCloudProgressAvailable(() => available++);
RecordControl.getInstance().onCloudRecordsApplied(() => applied++);
await start();
assert.deepEqual([available, applied, stage.getProgress(), stage.getCloudProgress(), coins.getValue()], [1, 1, 3, 20, 220]);
assert.equal(coins, RecordControl.getInstance().getRecord("coins"));
await verify(20, 220);
console.log("S06 双改合并与原引用");
for (const n of [19, 20, 21]) {
    stage.setProgress(n);
    if (n === 20) assert.equal(stage.restoreCloudProgress(), false);
    await verify(Math.max(n, 20), 220);
}
console.log("S07 追平不上传，反超再上传");
restart();
STORAGE.clear();
stage = StageControl.getInstance();
await start();
assert.equal(stage.getProgress(), 1);
assert.equal(stage.restoreCloudProgress(), true);
assert.equal(stage.restoreCloudProgress(), false);
assert.equal(stage.getProgress(), 21);
assert.equal(RecordControl.getInstance().getLocalValue("coins"), 220);
assert.equal(RecordControl.getInstance().getLocalValue("reward", "b"), 7);
assert.equal(STORAGE.get("hysf.record.v1:reward:a"), "3|" + records.reward.a.deadline);
console.log("S08 空设备恢复");
stage.setProgress(71);
await verify(71, 220);
stage.setProgress(122);
await verify(71, 220);
console.log("S09 领先 50 和 51 的边界");
restart();
await start(false);
stage = StageControl.getInstance();
assert.equal(stage.getProgress(), 122);
stage.setProgress(123);
RecordControl.getInstance().getRecord("coins").reset(0, 250);
assert.equal(stage.getCloudProgress(), null);
await verify(71, 220);
console.log("S10 关闭后仅更新本地");
lifetime.abort();
