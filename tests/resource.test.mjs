import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
    AnimationClip,
    AudioClip,
    ImageAsset,
    Material,
    Node,
    Prefab,
    Scene,
    SpriteAtlas,
    SpriteFrame,
    Texture2D,
    getLoadBundleCallCount,
    registerMockBundle,
    resetCcMock,
    setMockDirectorHandlers,
    setMockRemoteHandler,
} from "./cc-mock.mjs";
import { resetCommandSchedulerForTests } from "../dist/common/Commands/CommandScheduler.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { resetResourceManagerForTests } from "../dist/resource/ResourceManager.js";
import {
    CommandQueueMode,
    CommandScheduler,
    CommandState,
    CoreLog,
    LogConfig,
    ResourceManager,
    SwitchSceneCommand,
} from "../dist/index.js";

describe("Resource 模块（ResourceHandle / ResourceManager / SwitchSceneCommand）", () => {
    beforeEach(() => {
        resetCcMock();
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault({ alwaysLogErrors: false }));
        resetCommandSchedulerForTests();
        resetResourceManagerForTests();
    });

    afterEach(() => {
        resetResourceManagerForTests();
        resetCommandSchedulerForTests();
        resetCoreLogForTests();
        resetCcMock();
    });

    it("并发加载同一 Bundle 自动去重，且句柄引用计数准确并幂等释放", async () => {
        const prefab = new Prefab("Player");
        const spriteFrame = new SpriteFrame("HeroIcon");
        const texture = new Texture2D("HeroTex");
        const audio = new AudioClip("Click");
        const anim = new AnimationClip("Walk");
        const material = new Material("Glow");

        const bundle = registerMockBundle("game", {
            assets: new Map([
                ["prefabs/player|Prefab", prefab],
                ["icons/hero/spriteFrame|SpriteFrame", spriteFrame],
                ["textures/hero/texture|Texture2D", texture],
                ["audio/click|AudioClip", audio],
                ["anim/walk|AnimationClip", anim],
                ["mat/glow|Material", material],
            ]),
        });

        const rm = ResourceManager.getInstance();
        const [b1, b2] = await Promise.all([
            rm.loadBundleAsync("game"),
            rm.loadBundleAsync("game"),
        ]);
        assert.equal(b1, b2);
        assert.equal(getLoadBundleCallCount("game"), 1);

        // 并发加载同一 Prefab 只触发一次底层 bundle.load，但发放两个独立句柄
        const [h1, h2] = await Promise.all([
            rm.getPrefabAsync("game", "prefabs/player"),
            rm.getPrefabAsync("game", "prefabs/player"),
        ]);
        assert.equal(bundle.loadCalls, 1);
        assert.equal(h1.asset, prefab);
        assert.equal(h2.asset, prefab);
        assert.equal(rm.getAssetRefCount("game", "prefabs/player", Prefab), 2);

        // 幂等释放第一个句柄
        h1.dispose();
        h1.dispose();
        assert.equal(h1.isReleased, true);
        assert.throws(() => h1.asset);
        assert.equal(rm.getAssetRefCount("game", "prefabs/player", Prefab), 1);
        assert.equal(bundle.released.length, 0);

        // 释放最后一个句柄后触发 bundle.release
        h2.dispose();
        assert.equal(rm.getAssetRefCount("game", "prefabs/player", Prefab), 0);
        assert.equal(bundle.released.length, 1);
        assert.equal(bundle.released[0].path, "prefabs/player");

        // 便捷类型方法自动补齐 /spriteFrame 与 /texture 后缀
        const sfHandle = await rm.getSpriteFrameAsync("game", "icons/hero");
        const texHandle = await rm.getTextureAsync("game", "textures/hero");
        const audioHandle = await rm.getAudioClipAsync("game", "audio/click");
        const animHandle = await rm.getAnimationClipAsync("game", "anim/walk");
        const matHandle = await rm.getMaterialAsync("game", "mat/glow");
        assert.equal(sfHandle.asset, spriteFrame);
        assert.equal(texHandle.asset, texture);
        assert.equal(audioHandle.asset, audio);
        assert.equal(animHandle.asset, anim);
        assert.equal(matHandle.asset, material);

        sfHandle.dispose();
        texHandle.dispose();
        audioHandle.dispose();
        animHandle.dispose();
        matHandle.dispose();
    });

    it("SpriteAtlas 失效缓存会自愈重载，且静态取帧辅助方法安全处理空值", async () => {
        const frameA = new SpriteFrame("btn_ok");
        let loadIndex = 0;
        const bundle = registerMockBundle("ui", {
            assets: new Map([
                [
                    "atlas/common|SpriteAtlas",
                    () => {
                        loadIndex += 1;
                        return new SpriteAtlas(`common_${loadIndex}`, { btn_ok: frameA });
                    },
                ],
            ]),
        });

        const rm = ResourceManager.getInstance();
        const h1 = await rm.getAtlasAsync("ui", "atlas/common");
        assert.equal(ResourceManager.getSpriteFrameFromAtlas(h1.asset, "btn_ok"), frameA);
        assert.equal(ResourceManager.getSpriteFrameFromAtlas(h1.asset, "missing"), null);
        assert.equal(ResourceManager.getSpriteFrameFromAtlas(null, "btn_ok"), null);

        // 模拟图集内部 _spriteFrames 被引擎释放清空
        h1.asset._spriteFrames = null;

        const h2 = await rm.getAtlasAsync("ui", "atlas/common");
        assert.equal(bundle.loadCalls, 2);
        assert.equal(h1.isReleased, true);
        assert.equal(h2.asset.name, "common_2");
        h2.dispose();
    });

    it("远程图片按 URL 合并缓存与计数，最后一份释放时销毁 Texture2D 与 SpriteFrame", async () => {
        let remoteCalls = 0;
        setMockRemoteHandler((url, onComplete) => {
            remoteCalls += 1;
            onComplete(null, new ImageAsset(url));
        });

        const rm = ResourceManager.getInstance();
        const url = "https://cdn.example.com/avatar.png";
        const [r1, r2] = await Promise.all([
            rm.getRemoteSpriteFrameAsync(url),
            rm.getRemoteSpriteFrameAsync(url),
        ]);
        assert.equal(remoteCalls, 1);
        assert.equal(r1.asset, r2.asset);
        assert.equal(rm.getRemoteSpriteFrameRefCount(url), 2);

        const spriteFrame = r1.asset;
        const texture = spriteFrame.texture;
        r1.dispose();
        assert.equal(spriteFrame.isValid, true);
        assert.equal(texture.isValid, true);

        r2.dispose();
        assert.equal(rm.getRemoteSpriteFrameRefCount(url), 0);
        assert.equal(spriteFrame.isValid, false);
        assert.equal(texture.isValid, false);
    });

    it("统一 getNodeAsync/releaseNode 自动区分独立实例与托管池，并支持延迟关闭池", async () => {
        const standalonePrefab = new Prefab("Popup");
        const pooledPrefab = new Prefab("Coin");
        const parent = new Node("Root");

        registerMockBundle("game", {
            assets: new Map([
                ["prefabs/popup|Prefab", standalonePrefab],
                ["prefabs/coin|Prefab", pooledPrefab],
            ]),
        });

        const rm = ResourceManager.getInstance();

        // 1) 未注册池：独立受管实例，归还时销毁节点并释放 Prefab 句柄
        const popup = await rm.getNodeAsync("game", "prefabs/popup", parent);
        assert.equal(popup.parent, parent);
        assert.equal(rm.getAssetRefCount("game", "prefabs/popup", Prefab), 1);
        assert.equal(rm.releaseNode(popup), true);
        assert.equal(popup.isValid, false);
        assert.equal(rm.getAssetRefCount("game", "prefabs/popup", Prefab), 0);
        assert.equal(rm.releaseNode(popup), false);

        // 2) 已注册池：首次 prewarm / getNodeAsync 惰性加载 Prefab，并在 unregister 后等待活动节点归还再释放 Prefab
        rm.registerNodePool("game", "prefabs/coin", { capacity: 2 });
        assert.equal(rm.hasNodePool("game", "prefabs/coin"), true);
        assert.equal(rm.getAssetRefCount("game", "prefabs/coin", Prefab), 0);

        await rm.prewarmNodePoolAsync("game", "prefabs/coin", 1);
        assert.equal(rm.getAssetRefCount("game", "prefabs/coin", Prefab), 1);

        const coin = await rm.getNodeAsync("game", "prefabs/coin", parent);
        assert.equal(coin.parent, parent);

        assert.equal(rm.unregisterNodePool("game", "prefabs/coin"), true);
        assert.equal(rm.hasNodePool("game", "prefabs/coin"), false);
        // 尚有活动节点未归还，Prefab 仍被占用且不允许重新获取或重复注册
        assert.equal(rm.getAssetRefCount("game", "prefabs/coin", Prefab), 1);
        await assert.rejects(() => rm.getNodeAsync("game", "prefabs/coin"));
        assert.throws(() => rm.registerNodePool("game", "prefabs/coin", { capacity: 2 }));

        // 归还最后一个活动节点后，池完成最终释放并释放 Prefab 句柄
        assert.equal(rm.releaseNode(coin), true);
        assert.equal(coin.isValid, false);
        assert.equal(rm.getAssetRefCount("game", "prefabs/coin", Prefab), 0);

        // 完成后允许重新注册
        rm.registerNodePool("game", "prefabs/coin", { capacity: 2 });
        assert.equal(rm.hasNodePool("game", "prefabs/coin"), true);
    });

    it("preloadSceneAsync / loadSceneAsync 阻止重叠场景切换，并与 SwitchSceneCommand 协同工作", async () => {
        const bundle = registerMockBundle("scenes", {});
        const rm = ResourceManager.getInstance();

        await rm.preloadSceneAsync("Battle", "scenes");
        assert.deepEqual(bundle.preloadedScenes, ["Battle"]);

        let finishFirstScene;
        setMockDirectorHandlers({
            loadScene: (sceneName, onLaunched, setCurrent) => {
                finishFirstScene = () => {
                    const next = new Scene(sceneName);
                    setCurrent(next);
                    onLaunched(null, next);
                };
                return true;
            },
        });

        const firstPromise = rm.loadSceneAsync("Battle", "scenes");
        await assert.rejects(() => rm.loadSceneAsync("Home"), /already in progress/);

        // 等待微任务让 loadBundleAsync 完成并调用 director.loadScene
        await new Promise((resolve) => setTimeout(resolve, 10));
        finishFirstScene();
        const scene = await firstPromise;
        assert.equal(scene.name, "Battle");

        // 通过 SwitchSceneCommand 在 CommandScheduler 中切换场景
        setMockDirectorHandlers({});
        const scheduler = CommandScheduler.getInstance();
        scheduler.start();
        const switchCmd = new SwitchSceneCommand("Lobby");
        scheduler.addCommand(switchCmd, CommandQueueMode.Sequential);
        scheduler.tick(0.016);
        await new Promise((resolve) => setTimeout(resolve, 10));
        scheduler.tick(0.016);
        assert.equal(switchCmd.state, CommandState.Succeeded);
    });

    it("ResourceManager.dispose() 使所有已有句柄失效并清理全部受管资源", async () => {
        const prefab = new Prefab("Hero");
        const bundle = registerMockBundle("core", {
            assets: new Map([["hero|Prefab", prefab]]),
        });

        const rm = ResourceManager.getInstance();
        const handle = await rm.getPrefabAsync("core", "hero");
        const remoteHandle = await rm.getRemoteSpriteFrameAsync("https://cdn.example.com/a.png");

        rm.dispose();
        assert.equal(handle.isReleased, true);
        assert.equal(remoteHandle.isReleased, true);
        assert.throws(() => handle.asset);
        assert.throws(() => remoteHandle.asset);
        assert.equal(bundle.released.length, 1);
    });
});
