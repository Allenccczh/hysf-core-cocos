import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setLocalStorageBackendForTests } from "../dist/common/Storage/LocalStorage.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { resetRecordControlForTests } from "../dist/record/RecordControl.js";
import { CoreLog, LogConfig, RecordControl, RecordType, TimeAssit } from "../dist/index.js";

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, v); },
        removeItem: (k) => { map.delete(k); },
    };
}

describe("Record and RecordControl", () => {
    let storage;

    beforeEach(() => {
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault());
        resetRecordControlForTests();
        storage = createMemoryStorage();
        setLocalStorageBackendForTests(storage);
    });

    afterEach(() => {
        setLocalStorageBackendForTests(null);
        resetRecordControlForTests();
        resetCoreLogForTests();
    });

    it("persists increments across sessions, isolates customKey, and handles expiration", () => {
        const changes = [];
        const unsub = RecordControl.getInstance().onChange((e) => changes.push(e));

        const dailyA = RecordControl.getInstance().getRecord("activityAttempts", "actA");
        const dailyB = RecordControl.getInstance().getRecord("activityAttempts", "actB");
        assert.equal(dailyA, RecordControl.getInstance().getRecord("activityAttempts", "actA"));
        assert.notEqual(dailyA, dailyB);

        dailyA.increment(RecordType.Day, 2);
        dailyA.increment(RecordType.Day, 1);
        assert.equal(dailyA.getValue(), 3);
        assert.equal(dailyB.getValue(), 0);
        assert.equal(changes.length, 2);
        assert.equal(changes[1].value, 3);
        assert.ok(changes[1].deadline > TimeAssit.getCurrentTime());

        // 模拟重启会话后惰性恢复持久化值。
        unsub();
        resetRecordControlForTests();
        const restored = RecordControl.getInstance().getRecord("activityAttempts", "actA");
        assert.equal(restored.getValue(), 3);

        // 写入已过期截止时间后 getValue 返回 0，再次 increment 从 0 起累加。
        restored.reset(TimeAssit.getCurrentTime() - 10, 99);
        assert.equal(restored.getValue(), 0);
        restored.increment(RecordType.Week, 4);
        assert.equal(restored.getValue(), 4);

        // reset(0, 0) 永久清零。
        restored.reset(0, 0);
        assert.equal(restored.getValue(), 0);
    });

    it("未开启同步也按协议限制键名和 Int32 边界，失败不改变原始值", () => {
        const control = RecordControl.getInstance();
        for (const [key, custom] of [
            ["bad.data", ""], ["$key", ""], ["bad\0key", ""], ["key", "$bad"],
            ["key", "a.b"], ["key", "bad\0"], ["key", "value"], ["key", "deadline"],
        ]) {
            assert.throws(() => control.getRecord(key, custom));
            assert.throws(() => control.getLocalValue(key, custom));
        }
        const record = control.getRecord("coins");
        record.reset(0, 2147483647);
        assert.throws(() => record.increment(), RangeError);
        assert.throws(() => record.reset(0, -2147483649), RangeError);
        assert.throws(() => record.reset(2147483648, 1), RangeError);
        assert.equal(record.getValue(), 2147483647);
        record.reset(0, -2147483648);
        assert.throws(() => record.increment(RecordType.Normal, -1), RangeError);
        assert.throws(() => record.increment(RecordType.Normal, 2147483648), RangeError);
        assert.equal(control.getLocalValue("coins"), -2147483648);
    });

    it("validates keys, record types, and gracefully recovers from corrupt storage", () => {
        const control = RecordControl.getInstance();
        assert.throws(() => control.getRecord("   "), /empty or whitespace/);

        const rec = control.getRecord("badData");
        assert.throws(() => rec.increment(99), RangeError);
        assert.throws(() => rec.increment(RecordType.Normal, 1.5), RangeError);
        assert.throws(() => rec.reset(-1, 5), RangeError);

        // 写入损坏的存储内容后新会话应按 0 恢复而不抛异常。
        storage.setItem("hysf.record.v1:corrupt:", "not-a-number|abc");
        resetRecordControlForTests();
        assert.equal(RecordControl.getInstance().getRecord("corrupt").getValue(), 0);
    });
});
