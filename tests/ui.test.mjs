import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
    Node,
    Prefab,
    Widget,
    registerMockBundle,
    resetCcMock,
    setInstantiateHookForTests,
    setMockViewportForTests,
} from "./cc-mock.mjs";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { resetResourceManagerForTests } from "../dist/resource/ResourceManager.js";
import { resetUIManagerForTests } from "../dist/ui/UIManager.js";
import {
    CoreLog,
    LogConfig,
    ResourceManager,
    SafeAreaFitter,
    UIBase,
    UIManager,
} from "../dist/index.js";

class CounterPanel extends UIBase {
    constructor() {
        super();
        this.value = 0;
        this.events = [];
        this.closingHook = null;
    }

    setParameters(params) {
        this.value = params;
        this.events.push(`param:${params}`);
    }

    onOpened() {
        this.events.push(`opened:${this.value}`);
    }

    async onClosingAsync() {
        this.events.push("closing:start");
        if (this.closingHook) {
            await this.closingHook();
        }
        this.events.push("closing:end");
    }

    onClosed() {
        this.events.push("closed");
    }
}

class SecondaryPanel extends UIBase {
    constructor() {
        super();
        this.openedCount = 0;
    }

    onOpened() {
        this.openedCount += 1;
    }
}

function createMountedUIManager() {
    const root = new Node("UIRoot");
    const manager = root.addComponent(UIManager);
    manager.onLoad();
    return { root, manager };
}

describe("UI 模块（UIBase / UIManager / SafeAreaFitter）", () => {
    beforeEach(() => {
        resetCcMock();
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault({ alwaysLogErrors: false }));
        resetResourceManagerForTests();
        resetUIManagerForTests();
    });

    afterEach(() => {
        resetUIManagerForTests();
        resetResourceManagerForTests();
        resetCoreLogForTests();
        resetCcMock();
    });

    it("强制单 UIManager 注册并在 onDestroy 时释放总线与实例槽", () => {
        assert.equal(UIManager.tryGetInstance(), null);
        assert.throws(() => UIManager.getInstance());

        const { manager } = createMountedUIManager();
        assert.equal(UIManager.getInstance(), manager);

        const dupNode = new Node("DupRoot");
        const dup = dupNode.addComponent(UIManager);
        assert.throws(() => dup.onLoad(), /already registered/);

        manager.onDestroy();
        assert.equal(UIManager.tryGetInstance(), null);
        assert.throws(() => manager.events.subscribe("opened", () => {}));
    });

    it("支持 Resource Prefab 打开、FIFO 串行队列、同 key 冲突拒绝、缓存复用、异步退场与驱逐释放", async () => {
        const { root, manager } = createMountedUIManager();
        const prefabA = new Prefab("CounterPanel");
        const prefabB = new Prefab("SecondaryPanel");

        const loadOrder = [];
        const resolvers = new Map();
        registerMockBundle("ui", {
            onLoad: (path, _type, onComplete) => {
                loadOrder.push(path);
                if (path === "panels/counter") {
                    resolvers.set(path, () => onComplete(null, prefabA));
                } else {
                    queueMicrotask(() => onComplete(null, prefabB));
                }
            },
        });

        setInstantiateHookForTests((prefab) => {
            const node = new Node(`${prefab.name}_node`);
            if (prefab === prefabA) {
                node.addComponent(CounterPanel);
            } else if (prefab === prefabB) {
                node.addComponent(SecondaryPanel);
            }
            return node;
        });

        const busEvents = [];
        manager.events.subscribe("opened", (e) => busEvents.push(`open:${e.key}`));
        manager.events.subscribe("closed", (e) => busEvents.push(`close:${e.key}:${e.destroyed}`));

        // FIFO：A 尚未完成时，B 排队等待，不先发起加载；重复打开 A 立即返回 null
        const openA = manager.openAsync({
            bundle: "ui",
            path: "panels/counter",
            params: 7,
            component: CounterPanel,
        });
        const dupA = await manager.openAsync({
            bundle: "ui",
            path: "panels/counter",
            params: 99,
        });
        assert.equal(dupA, null);

        const openB = manager.openAsync({
            bundle: "ui",
            path: "panels/secondary",
            component: SecondaryPanel,
        });

        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.deepEqual(loadOrder, ["panels/counter"]);

        resolvers.get("panels/counter")();
        const [panelA, panelB] = await Promise.all([openA, openB]);

        assert.deepEqual(loadOrder, ["panels/counter", "panels/secondary"]);
        assert.equal(panelA.value, 7);
        assert.deepEqual(panelA.events, ["param:7", "opened:7"]);
        assert.equal(manager.topUI, panelB);
        assert.deepEqual(manager.getStackSnapshot(), [panelA, panelB]);
        assert.equal(root.children[root.children.length - 1], panelB.node);

        // 缓存关闭（destroy=false）保留实例且可复用；关闭态重复关闭返回 false
        assert.equal(await manager.closeAsync("ui:panels/counter"), true);
        assert.equal(panelA.node.active, false);
        assert.equal(manager.isOpen("ui:panels/counter"), false);
        assert.equal(manager.getUI("ui:panels/counter", CounterPanel), panelA);
        assert.equal(await manager.closeAsync("ui:panels/counter", true), false);

        // 再次打开复用原实例并更新参数、置顶
        const reopenedA = await manager.openAsync({
            bundle: "ui",
            path: "panels/counter",
            params: 42,
        });
        assert.equal(reopenedA, panelA);
        assert.equal(panelA.value, 42);
        assert.equal(manager.topUI, panelA);

        // 退场动画异常会中止关闭且面板保持打开
        panelA.closingHook = async () => {
            throw new Error("tween interrupted");
        };
        await assert.rejects(() => manager.closeAsync("ui:panels/counter", true), /tween interrupted/);
        assert.equal(manager.isOpen("ui:panels/counter"), true);

        // 正常驱逐关闭：归还 ResourceManager 并释放 Prefab
        panelA.closingHook = null;
        assert.equal(await manager.closeTopAsync(true), true);
        assert.equal(manager.getUI("ui:panels/counter"), null);
        assert.equal(panelA.node.isValid, false);
        assert.equal(ResourceManager.getInstance().getAssetRefCount("ui", "panels/counter", Prefab), 0);
        assert.ok(busEvents.includes("close:ui:panels/counter:true"));
    });

    it("校验根组件唯一性，并在加载中调用 closeAsync 时安全取消与释放资源", async () => {
        const { manager } = createMountedUIManager();
        const badPrefab = new Prefab("NoUIBase");
        const slowPrefab = new Prefab("SlowPanel");
        let resolveSlowLoad;

        registerMockBundle("ui", {
            onLoad: (path, _type, onComplete) => {
                if (path === "bad") {
                    queueMicrotask(() => onComplete(null, badPrefab));
                } else {
                    resolveSlowLoad = () => onComplete(null, slowPrefab);
                }
            },
        });

        setInstantiateHookForTests((prefab) => {
            const node = new Node(`${prefab.name}_node`);
            if (prefab === slowPrefab) {
                node.addComponent(CounterPanel);
            }
            return node;
        });

        await assert.rejects(
            () => manager.openAsync({ bundle: "ui", path: "bad" }),
            /exactly one UIBase/,
        );
        assert.equal(ResourceManager.getInstance().getAssetRefCount("ui", "bad", Prefab), 0);

        const slowOpen = manager.openAsync({ bundle: "ui", path: "slow" });
        await new Promise((resolve) => setTimeout(resolve, 10));

        const closePromise = manager.closeAsync("ui:slow", true);
        resolveSlowLoad();

        const [opened, closed] = await Promise.all([slowOpen, closePromise]);
        assert.equal(opened, null);
        assert.equal(closed, true);
        assert.equal(ResourceManager.getInstance().getAssetRefCount("ui", "slow", Prefab), 0);
    });

    it("支持场景预置 UI 接管、冲突拒绝，以及关闭驱逐时不销毁场景对象", async () => {
        const { root, manager } = createMountedUIManager();
        const sceneNode = new Node("SceneCounter");
        const panel = sceneNode.addComponent(CounterPanel);

        const otherNode = new Node("OtherCounter");
        const otherPanel = otherNode.addComponent(CounterPanel);

        const opened = manager.openSceneUI("scene/counter", panel, 11);
        assert.equal(opened, panel);
        assert.equal(sceneNode.parent, root);
        assert.equal(panel.value, 11);

        // 同 key 异实例、同实例异 key 均返回 null
        assert.equal(manager.openSceneUI("scene/counter", otherPanel), null);
        assert.equal(manager.openSceneUI("scene/alias", panel), null);

        // destroy=true 仅解除 UIManager 记录并停用，不销毁场景节点
        assert.equal(await manager.closeUIAsync(panel, true), true);
        assert.equal(sceneNode.active, false);
        assert.equal(sceneNode.isValid, true);
        assert.equal(manager.getUI("scene/counter"), null);

        // 驱逐后可重新用新 key 接管
        assert.equal(manager.openSceneUI("scene/rebound", panel, 22), panel);
        assert.equal(panel.value, 22);
    });

    it("SafeAreaFitter 仅避让顶部与左右安全区、保持底部贴屏，并响应尺寸与 topPadding 变化", () => {
        const insets = SafeAreaFitter.computeInsets(
            { width: 750, height: 1624 },
            { x: 12, y: 68, width: 726, height: 1468 },
            24,
        );
        // top = 1624 - (68 + 1468) + 24 = 88 + 24 = 112; right = 750 - (12 + 726) = 12
        assert.deepEqual(insets, { top: 112, bottom: 0, left: 12, right: 12 });

        setMockViewportForTests(
            { width: 750, height: 1624 },
            { x: 0, y: 68, width: 750, height: 1468 },
        );
        const container = new Node("SafeAreaContainer");
        const fitter = container.addComponent(SafeAreaFitter);
        fitter.topPadding = 20;
        fitter.onEnable();

        const widget = container.getComponent(Widget);
        assert.ok(widget);
        assert.equal(widget.top, 108);
        assert.equal(widget.bottom, 0);
        assert.equal(widget.left, 0);
        assert.equal(widget.right, 0);
        assert.equal(widget.updateAlignmentCalls, 1);

        // 未变化时 update 不重复排版
        fitter.update();
        assert.equal(widget.updateAlignmentCalls, 1);

        // 模拟旋转/尺寸变化后 update 自动重算
        setMockViewportForTests(
            { width: 1624, height: 750 },
            { x: 88, y: 42, width: 1448, height: 708 },
        );
        fitter.update();
        assert.equal(widget.updateAlignmentCalls, 2);
        assert.equal(widget.top, 20);
        assert.equal(widget.left, 88);
        assert.equal(widget.right, 88);
        assert.equal(widget.bottom, 0);
    });
});
