import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { game, resetCcMock, sys } from "cc";
import { AppConfig, resetAppConfigForTests } from "../dist/AppConfig.js";
import { resetPlatformManagerForTests } from "../dist/sdk/PlatformManager.js";
import {
    PLATFORM_TYPE,
    PlatformBase,
    PlatformBl,
    PlatformBytedance,
    PlatformInfoWeb,
    PlatformInfoWindows,
    PlatformKs,
    PlatformManager,
    PlatformWechat,
    SdkEvent,
} from "../dist/index.js";

function createFakeRewardAd(options = {}) {
    let closeHandler;
    let errorHandler;
    let showCalls = 0;
    let loadCalls = 0;
    let destroyed = false;

    const ad = {
        show() {
            showCalls += 1;
            if (options.showImpl) {
                return options.showImpl(showCalls);
            }
            return Promise.resolve();
        },
        load() {
            loadCalls += 1;
            if (options.loadImpl) {
                return options.loadImpl(loadCalls);
            }
            return Promise.resolve();
        },
        destroy() {
            destroyed = true;
        },
        onClose(cb) {
            closeHandler = cb;
        },
        offClose(cb) {
            if (closeHandler === cb) {
                closeHandler = undefined;
            }
        },
        onError(cb) {
            errorHandler = cb;
        },
        offError(cb) {
            if (errorHandler === cb) {
                errorHandler = undefined;
            }
        },
    };

    return {
        ad,
        triggerClose: (result) => closeHandler?.(result),
        triggerError: (error) => errorHandler?.(error),
        getStats: () => ({ showCalls, loadCalls, destroyed }),
    };
}

class TimeoutTestPlatform extends PlatformBase {
    constructor(sdk) {
        super(PLATFORM_TYPE.BYTEDANCE, sdk);
    }

    getRewardAdUnitId() {
        return "reward-unit";
    }

    getInterstitialAdUnitId() {
        return "interstitial-unit";
    }

    getRewardAdCloseTimeoutMs() {
        return 30;
    }
}

class FastTimeoutWechat extends PlatformWechat {
    getSharePendingTimeoutMs() {
        return 30;
    }
}

describe("PlatformManager and Channel Adapters", () => {
    beforeEach(() => {
        resetCcMock();
        resetAppConfigForTests();
        resetPlatformManagerForTests();
        delete globalThis.tt;
        delete globalThis.wx;
        delete globalThis.ks;
        delete globalThis.bl;
        delete globalThis.window;
        delete globalThis.KSGameGlobal;
    });

    afterEach(() => {
        delete globalThis.tt;
        delete globalThis.wx;
        delete globalThis.ks;
        delete globalThis.bl;
        delete globalThis.window;
        delete globalThis.KSGameGlobal;
    });

    it("requires PlatformManager.init() before getPlatform() and caches instance", () => {
        const manager = PlatformManager.getInstance();
        assert.throws(() => manager.getPlatform(), /Call PlatformManager\.init\(\)/);

        sys.platform = "DESKTOP_BROWSER";
        const result = manager.init({
            getConfigUrl: (p) => `https://cfg/${PLATFORM_TYPE[p]}`,
        });
        assert.equal(result.platform, PLATFORM_TYPE.WINDOWS);
        assert.equal(manager.getSystemType(), "Windows");
        assert.equal(manager.getDeviceType(), PLATFORM_TYPE.WINDOWS);

        const p1 = manager.getPlatform();
        const p2 = manager.getPlatform();
        assert.equal(p1, p2);
        assert.equal(p1 instanceof PlatformInfoWindows, true);
    });

    it("simulates Windows and WebMobile behaviors accurately", async () => {
        const win = new PlatformInfoWindows();
        const web = new PlatformInfoWeb();
        assert.equal(win.platformType, PLATFORM_TYPE.WINDOWS);
        assert.equal(web.platformType, PLATFORM_TYPE.WEBMOBILE);
        assert.equal(win.autoLogin(), false);
        await assert.rejects(() => win.login(), /Native login is unavailable/);

        const rewardOk = await new Promise((resolve) => win.showRewardAd(resolve));
        const shareOk = await new Promise((resolve) => win.shareApp(resolve));
        const interstitialOk = await new Promise((resolve) => win.showInterstitialAd(resolve));
        assert.equal(rewardOk, true);
        assert.equal(shareOk, true);
        assert.equal(interstitialOk, false);
        assert.equal(await win.checkSidebarAvailableAsync(), false);
        assert.equal(await win.navigateToSidebarAsync(), false);
        assert.equal(win.isFromSidebar(), false);

        let navFailed = false;
        win.navigateToScene({ fail: () => { navFailed = true; } });
        assert.equal(navFailed, true);

        // 不支持的平台调用带 fail 回调的原生接口时，应明确触发 fail 而非静默挂起。
        const failures = [];
        win.authorize({ scope: "scope.userInfo", fail: () => failures.push("authorize") });
        win.openSetting({ fail: () => failures.push("openSetting") });
        win.checkshortcut({ fail: () => failures.push("checkshortcut") });
        win.addshortcut({ fail: () => failures.push("addshortcut") });
        win.requestSubscribeMessage({ fail: () => failures.push("requestSubscribeMessage") });
        win.savePictureToAlbum("test.png", { fail: () => failures.push("savePictureToAlbum") });
        assert.deepEqual(failures, [
            "authorize",
            "openSetting",
            "checkshortcut",
            "addshortcut",
            "requestSubscribeMessage",
            "savePictureToAlbum",
        ]);
    });

    it("抖音侧边栏兼容空 launchFrom 和 SDK 同步异常", async (t) => {
        const cause = new Error("SDK failure");
        let show;
        globalThis.tt = {
            getLaunchOptionsSync: () => ({ launchFrom: "", launch_from: "homepage", location: "sidebar_card" }),
            onShow: cb => { show = cb; },
            checkScene: () => { throw cause; },
            navigateToScene: () => { throw cause; },
        };
        const platform = new PlatformBytedance();
        platform.initNative();
        assert.equal(platform.lastShowInfo.isFromSidebar, true);
        show({ launchFrom: " ", launch_from: "homepage", location: "sidebar_card" });
        assert.equal(platform.lastShowInfo.launchFrom, "homepage");
        assert.equal(platform.isFromSidebar(), true);
        const warnings = t.mock.method(platform, "logWarn", () => {});
        assert.equal(await platform.checkSidebarAvailableAsync(), false);
        assert.equal(await platform.navigateToSidebarAsync(), false);
        assert.deepEqual(warnings.mock.calls.map(call => call.arguments[1]), [cause, cause]);
    });

    it("supports Douyin sidebar rules on cold start (scene + appInfo fallback) and onShow", async () => {
        let onShowCb;
        const events = [];
        globalThis.tt = {
            getLaunchOptionsSync: () => ({ scene: "011001" }),
            getAppInfoSync: () => ({ launchFrom: "homepage", location: "sidebar_card" }),
            onShow: (cb) => { onShowCb = cb; },
            checkScene: ({ scene, success }) => {
                assert.equal(scene, "sidebar");
                success?.({ isExist: true });
            },
            navigateToScene: ({ scene, success }) => {
                assert.equal(scene, "sidebar");
                success?.({});
            },
        };

        const douyin = new PlatformBytedance((event, payload) => events.push({ event, payload }));
        douyin.initNative();

        // 冷启动通过 getAppInfoSync 兜底识别侧边栏卡片入口。
        assert.equal(douyin.checkSideBar(), true);
        assert.equal(douyin.isFromSidebar(), true);
        assert.deepEqual(douyin.lastShowInfo, {
            scene: "011001",
            launchFrom: "homepage",
            location: "sidebar_card",
            isFromSidebar: true,
        });
        assert.equal(await douyin.checkSidebarAvailableAsync(), true);
        assert.equal(await douyin.navigateToSidebarAsync(), true);

        // 多播 show 监听 + 异常隔离验证。
        const snapshots = [];
        douyin.addShowListener(() => {
            throw new Error("listener boom");
        });
        const unsubscribe = douyin.addShowListener((info) => snapshots.push(info));

        onShowCb({ scene: "021036" });
        assert.equal(snapshots.length, 1);
        assert.equal(snapshots[0].scene, "021036");
        assert.equal(snapshots[0].isFromSidebar, true);
        assert.equal(events.length, 1);
        assert.equal(events[0].event, SdkEvent.CHECK_SCENE);

        // 支持 launch_from 下划线键名。
        onShowCb({ scene: "999999", launch_from: "homepage", location: "sidebar_card" });
        assert.equal(douyin.isFromSidebar(), true);
        assert.equal(douyin.lastShowInfo.launchFrom, "homepage");

        // 非侧边栏切前台时应刷新为 false。
        onShowCb({ scene: "011001", launchFrom: "search", location: "other" });
        assert.equal(douyin.isFromSidebar(), false);

        unsubscribe();
        onShowCb({ scene: "101036" });
        assert.equal(snapshots.length, 3);
        assert.equal(douyin.isFromSidebar(), true);

        // 验证抖音订阅消息自动读取 AppConfig.dytmplIds。
        AppConfig.register({ gameID: 3001, name: "DY", dytmplIds: ["dy-tmpl-1"] });
        AppConfig.setCurrentGameID(3001);
        let receivedTmplIds;
        globalThis.tt.requestSubscribeMessage = ({ tmplIds, success }) => {
            receivedTmplIds = tmplIds;
            success?.({});
        };
        let subSuccess = false;
        douyin.requestSubscribeMessage({ success: () => { subSuccess = true; } });
        assert.deepEqual(receivedTmplIds, ["dy-tmpl-1"]);
        assert.equal(subSuccess, true);

        // 验证抖音分享关闭/取消的 4 种结算路径（complete 兜底、cancel、success+complete 不重入、仅 onShow 宽限期兜底）。
        globalThis.tt.shareAppMessage = ({ complete }) => {
            complete?.({});
        };
        const completeOnlyResult = await new Promise((resolve) => douyin.shareApp(resolve));
        assert.equal(completeOnlyResult, false);

        globalThis.tt.shareAppMessage = ({ cancel }) => {
            cancel?.({});
        };
        const cancelResult = await new Promise((resolve) => douyin.shareApp(resolve));
        assert.equal(cancelResult, false);

        let successCallbackCount = 0;
        globalThis.tt.shareAppMessage = ({ success, complete }) => {
            success?.({ ok: true });
            complete?.({});
        };
        const successThenComplete = await new Promise((resolve) => douyin.shareApp((ok) => {
            successCallbackCount += 1;
            resolve(ok);
        }));
        assert.equal(successThenComplete, true);
        assert.equal(successCallbackCount, 1);

        // 验证无回调宿主下允许连续再次拉起分享，且不会阻塞。
        let shareInvokeCount = 0;
        globalThis.tt.shareAppMessage = () => {
            shareInvokeCount += 1;
        };
        douyin.shareApp();
        douyin.shareApp();
        assert.equal(shareInvokeCount, 2);
    });

    it("enforces ad mutual exclusion, retries with load(), rebuilds broken ads, and guards timeouts", async () => {
        let createdRewardCount = 0;
        let currentReward = createFakeRewardAd({
            showImpl: (attempt) => (attempt === 1 ? Promise.reject(new Error("need load")) : Promise.resolve()),
        });
        let resolveInterstitialShow;
        let createdInterstitialCount = 0;

        const sdk = {
            createRewardedVideoAd: () => {
                createdRewardCount += 1;
                return currentReward.ad;
            },
            createInterstitialAd: () => {
                createdInterstitialCount += 1;
                return {
                    show: () => new Promise((resolve) => { resolveInterstitialShow = resolve; }),
                    onClose: () => {},
                    onError: () => {},
                    destroy: () => {},
                };
            },
        };

        const platform = new TimeoutTestPlatform(sdk);

        // 1. 激励首次 show 失败后自动 load 并重试，展示期间阻止并发插屏与并发激励。
        const rewardResultPromise = new Promise((resolve) => platform.showRewardAd(resolve));
        const blockedInterstitial = await new Promise((resolve) => platform.showInterstitialAd(resolve));
        const blockedReward = await new Promise((resolve) => platform.showRewardAd(resolve));
        assert.equal(blockedInterstitial, false);
        assert.equal(blockedReward, false);

        // 等待微任务让 show -> load -> show 完成。
        await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal(currentReward.getStats().loadCalls, 1);
        assert.equal(currentReward.getStats().showCalls, 2);
        currentReward.triggerClose({ isEnded: true });
        assert.equal(await rewardResultPromise, true);

        // 2. 展示期间发生 SDK onError 应释放并销毁损坏实例，下次请求重建新实例。
        const brokenReward = currentReward;
        const nextReward = createFakeRewardAd();
        const errResultPromise = new Promise((resolve) => platform.showRewardAd(resolve));
        await new Promise((resolve) => setTimeout(resolve, 5));
        currentReward = nextReward;
        brokenReward.triggerError(new Error("ad playback crashed"));
        assert.equal(await errResultPromise, false);
        assert.equal(brokenReward.getStats().destroyed, true);

        // 3. 超时保护：宿主永不触发 onClose 时自动超时解锁。
        const timeoutResult = await new Promise((resolve) => platform.showRewardAd(resolve));
        assert.equal(timeoutResult, false);
        assert.equal(createdRewardCount, 2);
        assert.equal(nextReward.getStats().destroyed, true);

        // 4. 插屏播放中也会阻止并发插屏与并发激励。
        const interstitialPromise = new Promise((resolve) => platform.showInterstitialAd(resolve));
        const concurrentInterstitial = await new Promise((resolve) => platform.showInterstitialAd(resolve));
        const concurrentReward = await new Promise((resolve) => platform.showRewardAd(resolve));
        assert.equal(concurrentInterstitial, false);
        assert.equal(concurrentReward, false);
        resolveInterstitialShow();
        assert.equal(await interstitialPromise, true);
        // 验证 initNative 预初始化激励与插屏广告并在首次展示时直接复用。
        AppConfig.register({ gameID: 5386, name: "Preload", byteAdID: "dy-r-1", byteIAdID: "dy-i-1" });
        AppConfig.setCurrentGameID(5386);
        let preloadedRewardCreates = 0;
        let preloadedInterstitialCreates = 0;
        let rewardLoadCb;
        globalThis.tt = {
            getLaunchOptionsSync: () => ({ scene: "011001" }),
            createRewardedVideoAd: () => {
                preloadedRewardCreates += 1;
                return {
                    show: () => Promise.resolve(),
                    onLoad: (cb) => { rewardLoadCb = cb; },
                    onClose: () => {},
                    onError: () => {},
                };
            },
            createInterstitialAd: () => {
                preloadedInterstitialCreates += 1;
                return {
                    show: () => Promise.resolve(),
                    onLoad: () => {},
                    onClose: () => {},
                    onError: () => {},
                };
            },
        };
        const preloadedDouyin = new PlatformBytedance();
        preloadedDouyin.initNative();
        assert.equal(preloadedRewardCreates, 1);
        assert.equal(preloadedInterstitialCreates, 1);
        rewardLoadCb?.();
        const shownPreloaded = await new Promise((resolve) => preloadedDouyin.showInterstitialAd(resolve));
        assert.equal(shownPreloaded, true);
        assert.equal(preloadedInterstitialCreates, 1);
    });

    it("handles WeChat share timeout safeguard, disabled interstitial, desktop scene, and frame rate sync", async () => {
        AppConfig.register({
            gameID: 5386,
            name: "WX",
            wechatAdID: "wx-r-1",
            wechatIAdID: "wx-i-1",
        });
        AppConfig.setCurrentGameID(5386);

        let onShowCb;
        let preferredFps = 0;
        let interstitialCreateCalls = 0;
        globalThis.wx = {
            getLaunchOptionsSync: () => ({ scene: "1023" }),
            onShow: (cb) => { onShowCb = cb; },
            setPreferredFramesPerSecond: (fps) => { preferredFps = fps; },
            shareAppMessage: () => {},
            createInterstitialAd: () => {
                interstitialCreateCalls += 1;
                return { show: () => Promise.resolve(), onClose: () => {} };
            },
        };

        const wechat = new FastTimeoutWechat();
        wechat.initNative();
        assert.equal(wechat.checkDesktop(), true);
        assert.equal(interstitialCreateCalls, 0);

        const wechatInterstitial = await new Promise((resolve) => wechat.showInterstitialAd(resolve));
        assert.equal(wechatInterstitial, false);
        assert.equal(interstitialCreateCalls, 0);

        wechat.setFrameRate(30);
        assert.equal(game.frameRate, 30);
        assert.equal(preferredFps, 30);

        // 迅速返回前台被估算为未完成分享。
        const quickShare = new Promise((resolve) => wechat.shareApp(resolve));
        onShowCb({ scene: "1001" });
        assert.equal(await quickShare, false);

        // 永远未收到 onShow 时由超时保护解锁，防止后续分享永久卡死。
        const timedOutShare = await new Promise((resolve) => wechat.shareApp(resolve));
        assert.equal(timedOutShare, false);
    });

    it("supports Kuaishou legacy ad fields, sidebar/desktop detection, and Bilibili query scene", async () => {
        AppConfig.register({
            gameID: 2001,
            name: "KS-BL",
            KsAdID: "legacy-ks-reward",
            KsIAdID: "legacy-ks-interstitial",
            blAdID: "bl-reward",
        });
        AppConfig.setCurrentGameID(2001);

        let loginForce;
        let ksRewardUnit;
        globalThis.ks = {
            getLaunchOptionsSync: () => ({ scene: "011023", from: "shortcut_app" }),
            login: ({ force, success }) => {
                loginForce = force;
                success?.({ code: "ks-code" });
            },
            checkSliderBarIsAvailable: ({ success }) => success?.({ isExist: true }),
            createRewardedVideoAd: ({ adUnitId }) => {
                ksRewardUnit = adUnitId;
                return null;
            },
        };

        const ksPlatform = new PlatformKs();
        ksPlatform.initNative();
        assert.equal(ksPlatform.checkSideBar(), true);
        assert.equal(ksPlatform.checkDesktop(), true);
        assert.equal(await ksPlatform.checkSidebarAvailableAsync(), true);
        assert.equal(await ksPlatform.login(), "ks-code");
        assert.equal(loginForce, true);
        assert.equal(await ksPlatform.login(false), "ks-code");
        assert.equal(loginForce, false);
        const ksAdRes = await new Promise((resolve) => ksPlatform.showRewardAd(resolve));
        assert.equal(ksAdRes, false);
        assert.equal(ksRewardUnit, "legacy-ks-reward");

        globalThis.bl = {
            getLaunchOptionsSync: () => ({ scene: "10000", query: { scene: "021036" } }),
        };
        const blPlatform = new PlatformBl();
        blPlatform.initNative();
        assert.equal(blPlatform.enterScene, "021036");
        assert.equal(blPlatform.isFromSidebar(), true);
        assert.equal(blPlatform.lastShowInfo.isFromSidebar, true);
        const blInterstitial = await new Promise((resolve) => blPlatform.showInterstitialAd(resolve));
        assert.equal(blInterstitial, false);
    });
});
