import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCommandSchedulerForTests } from "../dist/common/Commands/CommandScheduler.js";
import { resetModuleManagerForTests } from "../dist/common/Modules/Module.js";
import { setLocalStorageBackendForTests } from "../dist/common/Storage/LocalStorage.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import {
    AsyncCommand,
    Command,
    CommandQueueMode,
    CommandScheduler,
    CommandState,
    CoreLog,
    EventBus,
    LocalStorage,
    LogConfig,
    Module,
    ModuleManager,
    Singleton,
    TimeAssit,
} from "../dist/index.js";

class DemoService extends Singleton {
    constructor() {
        super();
        this.token = Math.random();
    }
}

class TicksCommand extends Command {
    constructor(requiredTicks, log, name) {
        super();
        this.requiredTicks = requiredTicks;
        this.ticks = 0;
        this.log = log;
        this.label = name;
    }

    onStart() {
        this.log.push(`${this.label}:start`);
    }

    onTick() {
        this.ticks += 1;
        this.log.push(`${this.label}:tick${this.ticks}`);
        return this.ticks >= this.requiredTicks;
    }

    onSucceeded() {
        this.log.push(`${this.label}:ok`);
    }

    onFailed() {
        this.log.push(`${this.label}:fail`);
    }

    onCanceled() {
        this.log.push(`${this.label}:cancel`);
    }
}

class ParentWithChildrenCommand extends Command {
    constructor(children, log) {
        super();
        this.children = children;
        this.log = log;
    }

    onStart(context) {
        this.capturedContext = context;
        this.log.push("parent:start");
        for (const [cmd, mode] of this.children) {
            context.enqueue(cmd, mode);
        }
    }

    onTick() {
        return true;
    }

    onSucceeded() {
        this.log.push("parent:ok");
    }

    onFailed() {
        this.log.push("parent:fail");
    }
}

class FailingCommand extends Command {
    constructor(mode, error) {
        super();
        this.mode = mode;
        this.error = error;
    }

    onTick() {
        if (this.mode === "fail") {
            this.fail(this.error);
            return false;
        }
        throw this.error;
    }
}

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, v); },
        removeItem: (k) => { map.delete(k); },
    };
}

describe("Common modules", () => {
    beforeEach(() => {
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault());
        resetCommandSchedulerForTests();
        resetModuleManagerForTests();
        DemoService.clearInstance();
        setLocalStorageBackendForTests(createMemoryStorage());
    });

    afterEach(() => {
        setLocalStorageBackendForTests(null);
        resetCommandSchedulerForTests();
        resetModuleManagerForTests();
        resetCoreLogForTests();
    });

    it("supports Singleton lifecycle and expected-instance safe clear", () => {
        assert.equal(DemoService.getExistingInstance(), null);
        const a = DemoService.getInstance();
        const b = DemoService.getInstance();
        assert.equal(a, b);
        assert.equal(DemoService.clearInstance({}), false);
        assert.equal(DemoService.clearInstance(a), true);
        assert.equal(DemoService.getExistingInstance(), null);
    });

    it("handles EventBus subscriptions, duplicate handlers, once, snapshot, and dispose", () => {
        const bus = new EventBus();
        const received = [];
        const handler = (n) => received.push(n);

        const unsub1 = bus.subscribe("score", handler);
        const unsub2 = bus.subscribe("score", handler);
        bus.once("score", (n) => received.push(n * 10));

        bus.publish("score", 2);
        assert.deepEqual(received, [2, 2, 20]);

        unsub1();
        bus.publish("score", 3);
        assert.deepEqual(received, [2, 2, 20, 3]);

        unsub2();
        bus.dispose();
        assert.equal(bus.isDisposed, true);
        assert.throws(() => bus.publish("score", 1), /disposed/);
        assert.throws(() => bus.subscribe("score", handler), /disposed/);
    });

    it("manages ModuleManager start order, late registration, rollback, and reverse stop", () => {
        const trace = [];
        class ModA extends Module {
            start() { trace.push("A:start"); }
            tick() { trace.push("A:tick"); }
            stop() { trace.push("A:stop"); }
        }
        class ModB extends Module {
            start() { trace.push("B:start"); }
            tick() { trace.push("B:tick"); }
            stop() { trace.push("B:stop"); }
        }
        class ModC extends Module {
            start() { trace.push("C:start"); }
            tick() { trace.push("C:tick"); }
            stop() { trace.push("C:stop"); }
        }

        const manager = ModuleManager.getInstance();
        const a = ModA.getInstance();
        ModB.getInstance();
        assert.equal(manager.getRequiredModule(ModA), a);

        manager.start();
        assert.deepEqual(trace, ["A:start", "B:start"]);

        // 迟注册在下次 tick 开头启动。
        ModC.getInstance();
        manager.tick(0.016);
        assert.deepEqual(trace, ["A:start", "B:start", "C:start", "A:tick", "B:tick", "C:tick"]);

        manager.stop();
        assert.deepEqual(trace.slice(-3), ["C:stop", "B:stop", "A:stop"]);

        // 启动失败自动反序回滚已启动模块。
        resetModuleManagerForTests();
        const rollbackTrace = [];
        class OkMod extends Module {
            start() { rollbackTrace.push("ok:start"); }
            tick() {}
            stop() { rollbackTrace.push("ok:stop"); }
        }
        class BrokenMod extends Module {
            start() { throw new Error("boom"); }
            tick() {}
            stop() { rollbackTrace.push("broken:stop"); }
        }
        OkMod.getInstance();
        BrokenMod.getInstance();
        const mgr2 = ModuleManager.getInstance();
        assert.throws(() => mgr2.start(), /boom/);
        assert.equal(mgr2.isStarted, false);
        assert.deepEqual(rollbackTrace, ["ok:start", "ok:stop"]);
    });

    it("runs CommandScheduler sequential/concurrent/child commands, fail propagation, and AsyncCommand", async () => {
        const manager = ModuleManager.getInstance();
        const scheduler = CommandScheduler.getInstance();
        const log = [];

        const rejectedBeforeStart = new TicksCommand(1, log, "early");
        assert.equal(scheduler.addCommand(rejectedBeforeStart), false);
        assert.equal(rejectedBeforeStart.hasBeenEnqueued, false);

        manager.start();

        // 父命令带子命令 + 顺序命令 + 上下文失活校验。
        const childA = new TicksCommand(1, log, "cA");
        const childB = new TicksCommand(2, log, "cB");
        const parent = new ParentWithChildrenCommand(
            [
                [childA, CommandQueueMode.Sequential],
                [childB, CommandQueueMode.Concurrent],
            ],
            log,
        );
        assert.equal(scheduler.addCommand(parent), true);
        assert.throws(() => scheduler.addCommand(parent), /already been enqueued/);

        manager.tick(0.016);
        assert.throws(() => parent.capturedContext.enqueue(rejectedBeforeStart), /synchronously/);
        assert.equal(parent.state, CommandState.Running);
        assert.equal(childA.state, CommandState.Succeeded);
        assert.equal(childB.state, CommandState.Running);

        manager.tick(0.016);
        assert.equal(parent.state, CommandState.Succeeded);
        assert.equal(childB.state, CommandState.Succeeded);

        // fail() 取消同级命令，不向 tick 抛出异常。
        const failErr = new Error("business failure");
        const failing = new FailingCommand("fail", failErr);
        const sibling = new TicksCommand(1, log, "sib");
        scheduler.addCommand(failing);
        scheduler.addCommand(sibling);
        manager.tick(0.016);
        assert.equal(failing.state, CommandState.Failed);
        assert.equal(failing.failure, failErr);
        assert.equal(sibling.state, CommandState.Canceled);

        // 未处理异常清理同级后继续抛出。
        const crash = new FailingCommand("throw", new Error("unexpected"));
        const sibling2 = new TicksCommand(1, log, "sib2");
        scheduler.addCommand(crash);
        scheduler.addCommand(sibling2);
        assert.throws(() => manager.tick(0.016), /unexpected/);
        assert.equal(crash.state, CommandState.Failed);
        assert.equal(sibling2.state, CommandState.Canceled);

        // AsyncCommand 成功与失败路径。
        const okAsync = new AsyncCommand(async () => {
            await Promise.resolve();
        });
        scheduler.addCommand(okAsync);
        manager.tick(0.016);
        await new Promise((resolve) => setTimeout(resolve, 5));
        manager.tick(0.016);
        assert.equal(okAsync.state, CommandState.Succeeded);

        const badAsync = new AsyncCommand(async () => {
            throw new Error("async fail");
        });
        scheduler.addCommand(badAsync);
        manager.tick(0.016);
        await new Promise((resolve) => setTimeout(resolve, 5));
        manager.tick(0.016);
        assert.equal(badAsync.state, CommandState.Failed);
    });

    it("reads and writes typed values cleanly in LocalStorage", () => {
        assert.equal(LocalStorage.getInt("missing"), null);
        assert.equal(LocalStorage.hasKey("missing"), false);

        LocalStorage.setInt("level", 42);
        LocalStorage.setNumber("volume", 0.75);
        LocalStorage.setString("name", "Hysf");
        LocalStorage.setBool("muted", true);

        assert.equal(LocalStorage.getInt("level"), 42);
        assert.equal(LocalStorage.getNumber("volume"), 0.75);
        assert.equal(LocalStorage.getString("name"), "Hysf");
        assert.equal(LocalStorage.getBool("muted"), true);
        assert.equal(LocalStorage.hasKey("level"), true);

        LocalStorage.deleteKey("level");
        assert.equal(LocalStorage.hasKey("level"), false);
        assert.throws(() => LocalStorage.setString("   ", "x"), /empty or whitespace/);
        assert.throws(() => LocalStorage.setInt("badInt", 1.5), RangeError);
    });

    it("computes accurate local day/week/month reset boundaries and formats time in TimeAssit", () => {
        // 2026-06-15 05:00:00 本地时间（周一）
        const mondayFive = Math.floor(new Date(2026, 5, 15, 5, 0, 0, 0).getTime() / 1000);
        const expectedNextDayFive = Math.floor(new Date(2026, 5, 16, 5, 0, 0, 0).getTime() / 1000);
        const expectedPrevDayFive = Math.floor(new Date(2026, 5, 14, 5, 0, 0, 0).getTime() / 1000);
        const expectedNextMidnight = Math.floor(new Date(2026, 5, 16, 0, 0, 0, 0).getTime() / 1000);
        const expectedNextMonday = Math.floor(new Date(2026, 5, 22, 0, 0, 0, 0).getTime() / 1000);
        const expectedNextMonth = Math.floor(new Date(2026, 6, 1, 0, 0, 0, 0).getTime() / 1000);

        assert.equal(TimeAssit.getNextResetTime(mondayFive, 5), expectedNextDayFive);
        assert.equal(TimeAssit.getNextResetTime(mondayFive, 24), expectedNextMidnight);
        assert.equal(TimeAssit.getLastResetTime(mondayFive, 5), expectedPrevDayFive);
        assert.equal(TimeAssit.getNextWeekStartTime(mondayFive), expectedNextMonday);
        assert.equal(TimeAssit.getNextMonthStartTime(mondayFive), expectedNextMonth);

        // 跨年月份边界（2026-12-20 -> 2027-01-01）
        const decTime = Math.floor(new Date(2026, 11, 20, 12, 0, 0, 0).getTime() / 1000);
        const janNextYear = Math.floor(new Date(2027, 0, 1, 0, 0, 0, 0).getTime() / 1000);
        assert.equal(TimeAssit.getNextMonthStartTime(decTime), janNextYear);

        assert.throws(() => TimeAssit.getNextResetTime(mondayFive, 25), RangeError);
        assert.equal(TimeAssit.formatMMSS(125), "02:05");
        assert.equal(TimeAssit.formatHHMMSS(3661), "01:01:01");
        assert.equal(TimeAssit.formatHHMMSSMs(3661005), "01:01:01.005");
        assert.equal(TimeAssit.formatMMSS(-5), "00:00");
    });
});
