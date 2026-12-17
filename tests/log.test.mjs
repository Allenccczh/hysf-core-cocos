import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { CoreLog, LogCategory, LogConfig, PlatformInfoWindows } from "../dist/index.js";

describe("CoreLog and LogConfig", () => {
    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    let logs = [];
    let warns = [];
    let errors = [];

    beforeEach(() => {
        resetCoreLogForTests();
        logs = [];
        warns = [];
        errors = [];
        console.log = (...args) => logs.push(args);
        console.warn = (...args) => warns.push(args);
        console.error = (...args) => errors.push(args);
    });

    afterEach(() => {
        console.log = origLog;
        console.warn = origWarn;
        console.error = origError;
        resetCoreLogForTests();
    });

    it("reports missing configuration once on first actual write, not on queries", () => {
        assert.equal(CoreLog.isEnabled(LogCategory.Resource), true);
        assert.equal(CoreLog.isTagEnabled("Inventory"), true);
        assert.equal(warns.length, 0);

        CoreLog.log(LogCategory.Stage, "first");
        CoreLog.log(LogCategory.Stage, "second");
        assert.equal(warns.length, 1);
        assert.match(String(warns[0][0]), /LogConfig is not configured/);
        assert.equal(logs.length, 2);

        // configure(null) 重置漏配报告状态。
        CoreLog.configure(null);
        CoreLog.warn(LogCategory.Stage, "third");
        assert.equal(warns.length, 3);
    });

    it("enforces category toggles, alwaysLogErrors protection, and custom tags", () => {
        const config = LogConfig.createDefault();
        assert.equal(config.isEnabled(LogCategory.Platform), true);
        assert.equal(LogCategory.Config, 12);
        assert.equal(config.isEnabled(LogCategory.Config), true);
        assert.equal(config.isEnabled(LogCategory.Resource), false);
        assert.throws(() => config.setEnabled(999, true), RangeError);

        CoreLog.configure(config);
        CoreLog.log(LogCategory.Resource, "hidden");
        CoreLog.warn(LogCategory.Resource, "hidden warn");
        assert.equal(logs.length, 0);
        assert.equal(warns.length, 0);

        // alwaysLogErrors 默认开启，关闭分类时仍保留错误输出。
        CoreLog.error(LogCategory.Resource, "must appear");
        assert.equal(errors.length, 1);

        config.setAlwaysLogErrors(false);
        CoreLog.error(LogCategory.Resource, "now hidden");
        assert.equal(errors.length, 1);

        // 自定义标签格式化与总开关。
        CoreLog.log("Inventory", "item granted", { id: 7 });
        assert.deepEqual(logs[0], ["[Inventory] item granted", { id: 7 }]);

        config.setCustomTagEnabled(false);
        CoreLog.log("Inventory", "muted");
        assert.equal(logs.length, 1);
        assert.throws(() => CoreLog.log("   ", "bad tag"), /empty or whitespace/);
    });

    it("Record 和 Save 默认开启，可独立于 Net 切换", () => {
        assert.equal(LogCategory.Record, 13);
        assert.equal(LogCategory.Save, 14);
        const config = LogConfig.createDefault({ categories: { [LogCategory.Net]: false } });
        CoreLog.configure(config);
        CoreLog.log(LogCategory.Net, "hidden");
        CoreLog.log(LogCategory.Record, "record");
        CoreLog.log(LogCategory.Save, "save");
        config.setEnabled(LogCategory.Record, false);
        CoreLog.warn(LogCategory.Record, "hidden");
        CoreLog.warn(LogCategory.Save, "save");
        config.setEnabled(LogCategory.Save, false).setEnabled(LogCategory.Record, true);
        CoreLog.warn(LogCategory.Save, "hidden");
        CoreLog.warn(LogCategory.Record, "record");
        assert.deepEqual(logs, [["record"], ["save"]]);
        assert.deepEqual(warns, [["save"], ["record"]]);
    });

    it("controls PlatformBase diagnostic logs via LogCategory.Platform", () => {
        const config = LogConfig.createDefault({ categories: { [LogCategory.Platform]: false } });
        CoreLog.configure(config);

        const win = new PlatformInfoWindows();
        win.initNative();
        assert.equal(logs.length, 0);
        assert.equal(warns.length, 0);

        config.setEnabled(LogCategory.Platform, true);
        win.showRewardAd(() => {});
        assert.equal(logs.length, 2);
    });
});
