import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCommandSchedulerForTests } from "../dist/common/Commands/CommandScheduler.js";
import { resetLoadProgressTrackerForTests } from "../dist/load/LoadProgressTracker.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import {
    AsyncLoadCommand,
    CommandQueueMode,
    CommandScheduler,
    CommandState,
    CoreLog,
    LoadCommand,
    LoadPipeline,
    LoadProgressTracker,
    LogConfig,
} from "../dist/index.js";

class ManualLoadCommand extends LoadCommand {
    constructor(weight, statusText, name) {
        super(weight, statusText, name);
        this.done = false;
        this.failError = undefined;
        this.started = false;
        this.canceled = false;
    }

    advance(progress, statusText) {
        this.setProgress(progress);
        if (statusText !== undefined) {
            this.setStatusText(statusText);
        }
    }

    onLoadStart() {
        this.started = true;
    }

    onTick() {
        if (this.failError !== undefined) {
            this.fail(this.failError);
            return false;
        }
        return this.done;
    }

    onLoadCanceled() {
        this.canceled = true;
    }
}

describe("Load 模块（LoadCommand / LoadProgressTracker / LoadPipeline）", () => {
    beforeEach(() => {
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault({ alwaysLogErrors: false }));
        resetCommandSchedulerForTests();
        resetLoadProgressTrackerForTests();
    });

    afterEach(() => {
        resetCommandSchedulerForTests();
        resetLoadProgressTrackerForTests();
        resetCoreLogForTests();
    });

    it("LoadCommand 校验正权重、夹紧进度并在成功时自动补齐到 1", () => {
        assert.throws(() => new ManualLoadCommand(0), RangeError);
        assert.throws(() => new ManualLoadCommand(-2), RangeError);
        assert.throws(() => new ManualLoadCommand(Number.NaN), RangeError);
        assert.throws(() => new ManualLoadCommand(Number.POSITIVE_INFINITY), RangeError);

        const cmd = new ManualLoadCommand(4, "准备中", "StepA");
        assert.equal(cmd.weight, 4);
        assert.equal(cmd.progress, 0);
        assert.equal(cmd.weightedProgress, 0);

        cmd.advance(-0.5);
        assert.equal(cmd.progress, 0);
        cmd.advance(0.25, "加载配置");
        assert.equal(cmd.progress, 0.25);
        assert.equal(cmd.weightedProgress, 1);
        assert.equal(cmd.statusText, "加载配置");
        cmd.advance(2.5);
        assert.equal(cmd.progress, 1);

        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        cmd.advance(0.6);
        cmd.done = true;
        scheduler.addCommand(cmd, CommandQueueMode.Sequential);
        scheduler.tick(0.016);
        assert.equal(cmd.state, CommandState.Succeeded);
        assert.equal(cmd.progress, 1);
    });

    it("AsyncLoadCommand 支持连续进度上报、成功、失败与取消", async () => {
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();

        let resolveTask;
        const okCmd = new AsyncLoadCommand(
            async (report) => {
                report(0.4, "下载清单");
                await new Promise((resolve) => {
                    resolveTask = resolve;
                });
                report(0.9, "解析完成");
            },
            { weight: 2, statusText: "初始化", name: "AsyncOk" },
        );

        scheduler.addCommand(okCmd, CommandQueueMode.Sequential);
        scheduler.tick(0.016);
        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal(okCmd.progress, 0.4);
        assert.equal(okCmd.statusText, "下载清单");

        resolveTask();
        await new Promise((resolve) => setTimeout(resolve, 10));
        scheduler.tick(0.016);
        assert.equal(okCmd.state, CommandState.Succeeded);
        assert.equal(okCmd.progress, 1);

        const failCmd = new AsyncLoadCommand(async () => {
            throw new Error("manifest broken");
        });
        scheduler.addCommand(failCmd, CommandQueueMode.Sequential);
        scheduler.tick(0.016);
        await new Promise((resolve) => setTimeout(resolve, 10));
        scheduler.tick(0.016);
        assert.equal(failCmd.state, CommandState.Failed);
        assert.equal(failCmd.failure.message, "manifest broken");

        let sawCanceled = false;
        const cancelCmd = new AsyncLoadCommand(async (_report, isCanceled) => {
            await new Promise((resolve) => setTimeout(resolve, 15));
            sawCanceled = isCanceled();
        });
        scheduler.addCommand(cancelCmd, CommandQueueMode.Sequential);
        scheduler.tick(0.016);
        scheduler.stop();
        assert.equal(cancelCmd.state, CommandState.Canceled);
        await new Promise((resolve) => setTimeout(resolve, 25));
        assert.equal(sawCanceled, true);
    });

    it("LoadProgressTracker 支持加权连续进度汇总与多实例隔离", () => {
        const trackerA = new LoadProgressTracker();
        const trackerB = new LoadProgressTracker();
        const c1 = new ManualLoadCommand(1, "步骤1");
        const c2 = new ManualLoadCommand(3, "步骤2");

        trackerA.track(c1).track(c1).track(c2);
        assert.equal(trackerA.commands.length, 2);
        assert.equal(trackerB.commands.length, 0);
        assert.equal(trackerA.progress, 0);
        assert.equal(trackerA.statusText, "步骤1");

        c1.advance(1);
        c2.advance(0.5);
        // (1*1 + 3*0.5) / 4 = 2.5 / 4 = 0.625
        assert.equal(trackerA.progress, 0.625);

        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        c1.done = true;
        c2.done = true;
        scheduler.addCommand(c1, CommandQueueMode.Concurrent);
        scheduler.addCommand(c2, CommandQueueMode.Concurrent);
        scheduler.tick(0.016);

        assert.equal(trackerA.progress, 1);
        assert.equal(trackerA.isFinished, true);
        assert.equal(trackerA.isSucceeded, true);
        assert.equal(trackerA.isFailed, false);

        trackerA.reset();
        assert.equal(trackerA.progress, 0);
        assert.equal(trackerA.isFinished, false);
    });

    it("LoadPipeline.buildStages 按 dependsOn 拓扑分层并拒绝重复、缺失与环依赖", () => {
        const a = new ManualLoadCommand(1);
        const b = new ManualLoadCommand(1);
        const c = new ManualLoadCommand(1);
        const d = new ManualLoadCommand(1);

        const stages = LoadPipeline.buildStages([
            { id: "a", command: a },
            { id: "b", command: b, dependsOn: ["a"] },
            { id: "c", command: c, dependsOn: ["a"] },
            { id: "d", command: d, dependsOn: ["b", "c"] },
        ]);

        assert.equal(stages.length, 3);
        assert.deepEqual(stages[0], [a]);
        assert.deepEqual(stages[1], [b, c]);
        assert.deepEqual(stages[2], [d]);

        assert.throws(() => LoadPipeline.buildStages([
            { id: "", command: a },
        ]));
        assert.throws(() => LoadPipeline.buildStages([
            { id: "dup", command: a },
            { id: "dup", command: b },
        ]));
        assert.throws(() => LoadPipeline.buildStages([
            { id: "a", command: a, dependsOn: ["missing"] },
        ]));
        assert.throws(() => LoadPipeline.buildStages([
            { id: "a", command: a, dependsOn: ["b"] },
            { id: "b", command: b, dependsOn: ["a"] },
        ]));
    });

    it("LoadPipeline.enqueue 同阶段并发执行、阶段间形成屏障，失败时取消后续阶段", () => {
        const scheduler = CommandScheduler.getInstance();

        // 调度器未启动时返回 accepted=false 且不污染 tracker
        const unstartedTracker = new LoadProgressTracker();
        const notAccepted = LoadPipeline.enqueue(
            [{ id: "s1", command: new ManualLoadCommand(1) }],
            { scheduler, tracker: unstartedTracker },
        );
        assert.equal(notAccepted.accepted, false);
        assert.equal(unstartedTracker.commands.length, 0);

        scheduler.start();

        // 正常多阶段执行
        const a = new ManualLoadCommand(1, "A");
        const b = new ManualLoadCommand(2, "B");
        const c = new ManualLoadCommand(2, "C");
        const d = new ManualLoadCommand(5, "D");

        const { tracker, accepted } = LoadPipeline.enqueue([
            { id: "a", command: a },
            { id: "b", command: b, dependsOn: ["a"] },
            { id: "c", command: c, dependsOn: ["a"] },
            { id: "d", command: d, dependsOn: ["b", "c"] },
        ], { scheduler });
        assert.equal(accepted, true);

        scheduler.tick(0.016);
        assert.equal(a.started, true);
        assert.equal(b.started, false);
        assert.equal(c.started, false);
        assert.equal(d.started, false);

        a.done = true;
        scheduler.tick(0.016);
        assert.equal(a.state, CommandState.Succeeded);
        // 同一帧内 A 完成后，下一阶段 B 与 C 并发启动
        assert.equal(b.started, true);
        assert.equal(c.started, true);
        assert.equal(d.started, false);

        b.done = true;
        scheduler.tick(0.016);
        assert.equal(b.state, CommandState.Succeeded);
        assert.equal(c.state, CommandState.Running);
        assert.equal(d.started, false);

        c.done = true;
        scheduler.tick(0.016);
        assert.equal(c.state, CommandState.Succeeded);
        assert.equal(d.started, true);

        d.done = true;
        scheduler.tick(0.016);
        assert.equal(tracker.isFinished, true);
        assert.equal(tracker.isSucceeded, true);
        assert.equal(tracker.progress, 1);

        // 失败传播：阶段 1 失败取消同阶段剩余命令及未启动的阶段 2
        const f1 = new ManualLoadCommand(1, "F1");
        const f2 = new ManualLoadCommand(1, "F2");
        const f3 = new ManualLoadCommand(1, "F3");
        const failRun = LoadPipeline.enqueue([
            { id: "f1", command: f1 },
            { id: "f2", command: f2 },
            { id: "f3", command: f3, dependsOn: ["f1", "f2"] },
        ], { scheduler });
        f1.failError = new Error("stage1 fail");
        scheduler.tick(0.016);

        assert.equal(f1.state, CommandState.Failed);
        assert.equal(f2.state, CommandState.Canceled);
        assert.equal(f3.state, CommandState.Canceled);
        assert.equal(failRun.tracker.isFinished, true);
        assert.equal(failRun.tracker.isFailed, true);
        assert.equal(failRun.tracker.isSucceeded, false);
        assert.equal(failRun.tracker.firstFailure.message, "stage1 fail");
        assert.equal(failRun.tracker.statusText, "stage1 fail");
    });
});
