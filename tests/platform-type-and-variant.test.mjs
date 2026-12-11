import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCcMock, sys } from "cc";
import { AppConfig, resetAppConfigForTests } from "../dist/AppConfig.js";
import { ContentVariant, getRuntimePlatformType, initConfig, PLATFORM_TYPE } from "../dist/index.js";

function installMockWindow({ search = "", storage = {}, bl = undefined } = {}) {
    const store = new Map(Object.entries(storage));
    const mockWindow = {
        location: { search },
        localStorage: {
            getItem: (key) => (store.has(key) ? store.get(key) : null),
        },
        ...(bl !== undefined ? { bl } : {}),
    };
    globalThis.window = mockWindow;
}

describe("PlatformType and ContentVariant", () => {
    beforeEach(() => {
        resetCcMock();
        resetAppConfigForTests();
        ContentVariant.localContentGameID = null;
        ContentVariant.localContentPlatformType = null;
        delete globalThis.window;
        delete globalThis.KSGameGlobal;
    });

    afterEach(() => {
        delete globalThis.window;
        delete globalThis.KSGameGlobal;
    });

    it("detects all supported runtime platforms and builds configUrl", () => {
        sys.platform = "DESKTOP_BROWSER";
        assert.equal(getRuntimePlatformType(), PLATFORM_TYPE.WINDOWS);

        sys.platform = "MOBILE_BROWSER";
        assert.equal(getRuntimePlatformType(), PLATFORM_TYPE.WEBMOBILE);

        sys.platform = "BYTEDANCE_MINI_GAME";
        assert.equal(getRuntimePlatformType(), PLATFORM_TYPE.BYTEDANCE);

        sys.platform = "WECHAT_GAME";
        assert.equal(getRuntimePlatformType(), PLATFORM_TYPE.WECHAT);

        globalThis.KSGameGlobal = {};
        assert.equal(getRuntimePlatformType(), PLATFORM_TYPE.KUAISHOU);

        installMockWindow({ bl: {} });
        assert.equal(getRuntimePlatformType(), PLATFORM_TYPE.BILIBILI);

        const config = initConfig((platform) => `https://example.com/${PLATFORM_TYPE[platform]}.json`);
        assert.deepEqual(config, {
            platform: PLATFORM_TYPE.BILIBILI,
            configUrl: "https://example.com/BILIBILI.json",
        });
    });

    it("resolves ContentVariant overrides with precedence code > query > localStorage > actual", () => {
        AppConfig.register({ gameID: 1001, name: "Base" });
        AppConfig.setCurrentGameID(1001);
        sys.platform = "DESKTOP_BROWSER";

        // 仅 localStorage 生效。
        installMockWindow({
            storage: {
                "hysf.contentGameID": "2002",
                "hysf.contentPlatform": "ks",
            },
        });
        assert.equal(ContentVariant.getGameID(), 2002);
        assert.equal(ContentVariant.getPlatformType(), PLATFORM_TYPE.KUAISHOU);

        // URL 查询参数覆盖 localStorage。
        installMockWindow({
            search: "?contentGameID=3003&contentPlatform=douyin",
            storage: {
                "hysf.contentGameID": "2002",
                "hysf.contentPlatform": "ks",
            },
        });
        assert.equal(ContentVariant.getGameID(), 3003);
        assert.equal(ContentVariant.getPlatformType(), PLATFORM_TYPE.BYTEDANCE);
        assert.equal(ContentVariant.isVariant(3003, PLATFORM_TYPE.BYTEDANCE), true);

        // 代码赋值优先级最高。
        ContentVariant.localContentGameID = 4004;
        ContentVariant.localContentPlatformType = PLATFORM_TYPE.WECHAT;
        assert.equal(ContentVariant.getGameID(), 4004);
        assert.equal(ContentVariant.getPlatformType(), PLATFORM_TYPE.WECHAT);

        // 清除代码赋值后回退到 URL 参数。
        ContentVariant.localContentGameID = null;
        ContentVariant.localContentPlatformType = null;
        assert.equal(ContentVariant.getGameID(), 3003);
        assert.equal(ContentVariant.getPlatformType(), PLATFORM_TYPE.BYTEDANCE);
    });

    it("ignores local overrides on mini-game platforms", () => {
        AppConfig.register({ gameID: 1001, name: "Base" });
        AppConfig.setCurrentGameID(1001);
        sys.platform = "WECHAT_GAME";

        installMockWindow({
            search: "?contentGameID=3003&contentPlatform=douyin",
        });
        ContentVariant.localContentGameID = 4004;
        ContentVariant.localContentPlatformType = PLATFORM_TYPE.BYTEDANCE;

        assert.equal(ContentVariant.getGameID(), 1001);
        assert.equal(ContentVariant.getPlatformType(), PLATFORM_TYPE.WECHAT);
    });
});
