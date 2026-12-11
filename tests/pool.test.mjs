import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Node, Prefab, resetCcMock } from "./cc-mock.mjs";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { CoreLog, LogConfig, NodePool } from "../dist/index.js";

describe("Pool 模块（NodePool）", () => {
    beforeEach(() => {
        resetCcMock();
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault({ alwaysLogErrors: false }));
    });

    afterEach(() => {
        resetCoreLogForTests();
        resetCcMock();
    });

    it("校验构造参数并在 prewarm 时仅填充空闲池且不触发回调", () => {
        const prefab = new Prefab("Bullet");
        assert.throws(() => new NodePool(null, { capacity: 2 }));
        assert.throws(() => new NodePool(prefab, { capacity: 0 }), RangeError);
        assert.throws(() => new NodePool(prefab, { capacity: -1 }), RangeError);
        assert.throws(() => new NodePool(prefab, { capacity: 1.5 }), RangeError);

        let acquireCalls = 0;
        let releaseCalls = 0;
        const pool = new NodePool(prefab, {
            capacity: 3,
            onAcquire: () => {
                acquireCalls += 1;
            },
            onRelease: () => {
                releaseCalls += 1;
            },
        });

        assert.throws(() => pool.prewarm(-1), RangeError);
        assert.throws(() => pool.prewarm(4), RangeError);

        pool.prewarm(2);
        assert.equal(pool.idleCount, 2);
        assert.equal(pool.activeCount, 0);
        assert.equal(acquireCalls, 0);
        assert.equal(releaseCalls, 0);

        // 再次预热到相同或更小值不会多创建
        pool.prewarm(1);
        assert.equal(pool.idleCount, 2);
    });

    it("acquire/release 复用空闲实例、挂载父节点，并在超容时销毁多余实例", () => {
        const prefab = new Prefab("Enemy");
        const parent = new Node("Layer");
        const events = [];

        const pool = new NodePool(prefab, {
            capacity: 1,
            onAcquire: (node) => events.push(`acq:${node.name}`),
            onRelease: (node) => events.push(`rel:${node.name}`),
        });

        pool.prewarm(1);
        const n1 = pool.acquire(parent);
        assert.equal(pool.idleCount, 0);
        assert.equal(pool.activeCount, 1);
        assert.equal(n1.parent, parent);
        assert.equal(n1.active, true);

        const n2 = pool.acquire(parent);
        assert.equal(pool.activeCount, 2);
        assert.notEqual(n1, n2);

        assert.equal(pool.release(n1), true);
        assert.equal(pool.idleCount, 1);
        assert.equal(n1.parent, null);
        assert.equal(n1.active, false);
        assert.equal(n1.isValid, true);

        // 重复归还与未知节点返回 false
        assert.equal(pool.release(n1), false);
        assert.equal(pool.release(new Node("Foreign")), false);
        assert.equal(pool.release(null), false);

        // 超过 capacity=1，第二个归还的节点被销毁
        assert.equal(pool.release(n2), true);
        assert.equal(pool.idleCount, 1);
        assert.equal(pool.activeCount, 0);
        assert.equal(n2.isValid, false);

        // 再次 acquire 复用 n1
        const reused = pool.acquire(parent);
        assert.equal(reused, n1);
        assert.equal(events.length, 5);
    });

    it("onAcquire 抛错时回滚并销毁节点，onRelease 抛错时仍完成停用与回收", () => {
        const prefab = new Prefab("Trap");
        let shouldThrowAcquire = true;
        let acquiredNodeRef = null;

        const pool = new NodePool(prefab, {
            capacity: 2,
            onAcquire: (node) => {
                acquiredNodeRef = node;
                if (shouldThrowAcquire) {
                    throw new Error("acquire boom");
                }
            },
            onRelease: () => {
                throw new Error("release boom");
            },
        });

        assert.throws(() => pool.acquire(), /acquire boom/);
        assert.equal(pool.activeCount, 0);
        assert.equal(pool.idleCount, 0);
        assert.equal(acquiredNodeRef.isValid, false);

        shouldThrowAcquire = false;
        const okNode = pool.acquire();
        assert.equal(pool.activeCount, 1);

        assert.throws(() => pool.release(okNode), /release boom/);
        assert.equal(pool.activeCount, 0);
        assert.equal(pool.idleCount, 1);
        assert.equal(okNode.active, false);
        assert.equal(okNode.parent, null);
    });

    it("beginShutdown 销毁空闲实例、拒绝新借出，并将后续归还的活动实例销毁；支持 forgetDestroyedActive", () => {
        const prefab = new Prefab("Fx");
        const pool = new NodePool(prefab, { capacity: 2 });
        pool.prewarm(2);

        const active1 = pool.acquire();
        const active2 = pool.acquire();
        pool.release(active1); // 回到空闲池 (idle=1, active=1)

        pool.beginShutdown();
        assert.equal(pool.isShuttingDown, true);
        assert.equal(pool.idleCount, 0);
        assert.equal(active1.isValid, false);
        assert.equal(pool.activeCount, 1);

        assert.throws(() => pool.acquire());
        assert.throws(() => pool.prewarm(1));

        assert.equal(pool.release(active2), true);
        assert.equal(pool.activeCount, 0);
        assert.equal(active2.isValid, false);

        // 外部直接销毁活动实例的补偿路径
        const pool2 = new NodePool(prefab, { capacity: 1 });
        const ext = pool2.acquire();
        ext.destroy();
        assert.equal(pool2.forgetDestroyedActive(ext), true);
        assert.equal(pool2.activeCount, 0);
        assert.equal(pool2.forgetDestroyedActive(ext), false);
    });
});
