import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
    AudioClip,
    AudioSource,
    Node,
    game,
    registerMockBundle,
    resetCcMock,
} from "./cc-mock.mjs";
import { resetAudioManagerForTests } from "../dist/audio/AudioManager.js";
import { setLocalStorageBackendForTests } from "../dist/common/Storage/LocalStorage.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { resetResourceManagerForTests } from "../dist/resource/ResourceManager.js";
import {
    AudioManager,
    CoreLog,
    LogConfig,
    ResourceManager,
} from "../dist/index.js";

function createMountedAudioManager() {
    const node = new Node("AudioResident");
    const manager = node.addComponent(AudioManager);
    manager.onEnable();
    const sources = node.getComponents(AudioSource);
    return { node, manager, musicSource: sources[0], soundSource: sources[1] };
}

describe("Audio 模块（2D AudioManager）", () => {
    beforeEach(() => {
        resetCcMock();
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault({ alwaysLogErrors: false }));
        resetResourceManagerForTests();
        resetAudioManagerForTests();
    });

    afterEach(() => {
        resetAudioManagerForTests();
        resetResourceManagerForTests();
        setLocalStorageBackendForTests(undefined);
        resetCoreLogForTests();
        resetCcMock();
    });

    it("自动补齐双 AudioSource、禁用重复实例，并在 onDisable 时释放全部音频句柄", async () => {
        const bgm = new AudioClip("BgmMain");
        const sfx = new AudioClip("Click");
        registerMockBundle("audio", {
            assets: new Map([
                ["bgm/main|AudioClip", bgm],
                ["sfx/click|AudioClip", sfx],
            ]),
        });

        assert.equal(AudioManager.tryGetInstance(), null);
        const { manager, musicSource, soundSource } = createMountedAudioManager();
        assert.equal(AudioManager.getInstance(), manager);
        assert.equal(musicSource.playOnAwake, false);
        assert.equal(soundSource.playOnAwake, false);

        // 重复实例被自动禁用
        const dupNode = new Node("DupAudio");
        const dup = dupNode.addComponent(AudioManager);
        dup.onEnable();
        assert.equal(dup.enabled, false);
        assert.equal(AudioManager.getInstance(), manager);

        assert.equal(await manager.preloadClipAsync("audio", "sfx/click"), true);
        assert.equal(await manager.playMusicAsync("audio", "bgm/main", true), true);
        assert.equal(ResourceManager.getInstance().getAssetRefCount("audio", "bgm/main", AudioClip), 1);
        assert.equal(ResourceManager.getInstance().getAssetRefCount("audio", "sfx/click", AudioClip), 1);

        // 停用后立即停止播放并归还全部 ResourceHandle
        manager.onDisable();
        assert.equal(AudioManager.tryGetInstance(), null);
        assert.equal(musicSource.clip, null);
        assert.equal(ResourceManager.getInstance().getAssetRefCount("audio", "bgm/main", AudioClip), 0);
        assert.equal(ResourceManager.getInstance().getAssetRefCount("audio", "sfx/click", AudioClip), 0);
    });

    it("切歌防竞态：迟到的旧切歌请求不会覆盖最新曲目或 stopMusic()", async () => {
        const bgm1 = new AudioClip("BgmSlow");
        const bgm2 = new AudioClip("BgmFast");
        let resolveSlow;

        registerMockBundle("audio", {
            onLoad: (path, _type, onComplete) => {
                if (path === "bgm/slow") {
                    resolveSlow = () => onComplete(null, bgm1);
                } else {
                    queueMicrotask(() => onComplete(null, bgm2));
                }
            },
        });

        const { manager, musicSource } = createMountedAudioManager();

        const slowPromise = manager.playMusicAsync("audio", "bgm/slow", true);
        await new Promise((resolve) => setTimeout(resolve, 10));

        const fastResult = await manager.playMusicAsync("audio", "bgm/fast", true);
        assert.equal(fastResult, true);
        assert.equal(musicSource.clip, bgm2);

        resolveSlow();
        const slowResult = await slowPromise;
        assert.equal(slowResult, false);
        assert.equal(musicSource.clip, bgm2);

        // 同曲同 loop 保留进度，不重播
        const playCallsBefore = musicSource.playCalls;
        assert.equal(await manager.playMusicAsync("audio", "bgm/fast", true), true);
        assert.equal(musicSource.playCalls, playCallsBefore);

        // 暂停与恢复
        manager.pauseMusic();
        assert.equal(manager.isMusicPaused, true);
        assert.equal(musicSource.playing, false);
        manager.resumeMusic();
        assert.equal(manager.isMusicPaused, false);
        assert.equal(musicSource.playing, true);

        // stopMusic 清理状态
        manager.stopMusic();
        assert.equal(musicSource.clip, null);
        assert.equal(manager.currentMusicKey, "");
    });

    it("playSoundAsync 支持 oncePerFrame 同帧合批、音量缩放、静音与可选持久化", async () => {
        const coin = new AudioClip("Coin");
        registerMockBundle("audio", {
            assets: new Map([["sfx/coin|AudioClip", coin]]),
        });

        const { manager, soundSource } = createMountedAudioManager();
        manager.setSoundVolume(0.5);

        game.totalFrames = 100;
        assert.equal(await manager.playSoundAsync("audio", "sfx/coin", { oncePerFrame: true }), true);
        assert.equal(await manager.playSoundAsync("audio", "sfx/coin", { oncePerFrame: true }), false);
        assert.equal(soundSource.oneShotCalls.length, 1);
        assert.equal(soundSource.oneShotCalls[0].volumeScale, 0.5);

        // 下一帧允许再次播放
        game.totalFrames = 101;
        assert.equal(await manager.playSoundAsync("audio", "sfx/coin", { oncePerFrame: true, volumeScale: 0.4 }), true);
        assert.equal(soundSource.oneShotCalls.length, 2);
        assert.ok(Math.abs(soundSource.oneShotCalls[1].volumeScale - 0.2) < 1e-6);

        // 静音时不触发播放
        manager.setSoundMuted(true);
        game.totalFrames = 102;
        assert.equal(await manager.playSoundAsync("audio", "sfx/coin"), false);
        assert.equal(soundSource.oneShotCalls.length, 2);

        // 可选持久化
        const backing = new Map();
        setLocalStorageBackendForTests({
            getItem: (k) => backing.get(k) ?? null,
            setItem: (k, v) => backing.set(k, v),
            removeItem: (k) => backing.delete(k),
        });
        manager.setMusicVolume(0.35);
        manager.setMusicMuted(true);
        manager.saveVolumeSettings("test_audio");

        manager.setMusicVolume(1);
        manager.setSoundVolume(1);
        manager.setMusicMuted(false);
        manager.setSoundMuted(false);
        manager.loadVolumeSettings("test_audio");
        assert.equal(manager.musicVolume, 0.35);
        assert.equal(manager.soundVolume, 0.5);
        assert.equal(manager.musicMuted, true);
        assert.equal(manager.soundMuted, true);
    });

    it("bindPlatformAudioInterruption 在微信类音频中断时自动暂停并按需恢复背景音乐", async () => {
        const bgm = new AudioClip("Bgm");
        registerMockBundle("audio", {
            assets: new Map([["bgm/main|AudioClip", bgm]]),
        });

        const { manager, musicSource } = createMountedAudioManager();
        let onBegin;
        let onEnd;
        const fakeWechat = {
            registerAudioInterruption(beginCb, endCb) {
                onBegin = beginCb;
                onEnd = endCb;
            },
        };

        assert.equal(manager.bindPlatformAudioInterruption({}), false);
        assert.equal(manager.bindPlatformAudioInterruption(fakeWechat), true);

        await manager.playMusicAsync("audio", "bgm/main", true);
        assert.equal(musicSource.playing, true);

        onBegin();
        assert.equal(manager.isMusicPaused, true);
        assert.equal(musicSource.playing, false);

        onEnd();
        assert.equal(manager.isMusicPaused, false);
        assert.equal(musicSource.playing, true);

        // 若中断前已手动暂停，中断结束后不应错误恢复播放
        manager.pauseMusic();
        onBegin();
        onEnd();
        assert.equal(manager.isMusicPaused, true);
        assert.equal(musicSource.playing, false);
    });
});
