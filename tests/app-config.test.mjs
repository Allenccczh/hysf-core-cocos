import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { AppConfig, resetAppConfigForTests } from "../dist/AppConfig.js";

describe("AppConfig", () => {
    beforeEach(() => {
        resetAppConfigForTests();
    });

    it("throws when getting config or gameID before selection", () => {
        assert.throws(() => AppConfig.getAppConfig(), /No AppConfig selected/);
        assert.throws(() => AppConfig.getGameID(), /No AppConfig selected/);
    });

    it("rejects non-positive or non-integer gameID on register", () => {
        for (const invalidId of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
            assert.throws(
                () => AppConfig.register({ gameID: invalidId, name: "Invalid" }),
                /positive integer/,
            );
        }
    });

    it("按 Game ID 选择完整配置地址，未配置的马甲不沿用之前的地址", () => {
        const urls = ["https://example.com/main.json?channel=wx", "https://example.com/variant.json", ""];
        urls.forEach((configUrl, index) => AppConfig.register({ gameID: index + 1, name: "Test", configUrl }));
        AppConfig.register({ gameID: 4, name: "Legacy" });
        for (const gameID of [1, 2, 3, 1, 4]) {
            AppConfig.setCurrentGameID(gameID);
            assert.equal(AppConfig.getAppConfig().configUrl ?? "", urls[gameID - 1] ?? "");
        }
    });

    it("registers, selects, supports idempotent re-selection, and rejects duplicates", () => {
        const main = { gameID: 1001, name: "Main", wechatAdID: "wx-r" };
        const variant = { gameID: 1002, name: "Variant", byteAdID: "tt-r" };

        AppConfig.register(main);
        AppConfig.register(variant);
        assert.throws(() => AppConfig.register({ gameID: 1001, name: "Dup" }), /already registered/);
        assert.throws(() => AppConfig.setCurrentGameID(9999), /not registered/);

        AppConfig.setCurrentGameID(1001);
        assert.equal(AppConfig.getGameID(), 1001);
        assert.deepEqual(AppConfig.getAppConfig(), main);

        // 重复选用同一 gameID 保持幂等。
        assert.doesNotThrow(() => AppConfig.setCurrentGameID(1001));
        assert.equal(AppConfig.getGameID(), 1001);

        AppConfig.setCurrentGameID(1002);
        assert.equal(AppConfig.getGameID(), 1002);
    });
});
