import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { setHttpTransportForTests } from "../dist/net/HttpTextRequester.js";
import { CoreLog, HttpJsonRequester, HttpRequestTimeoutError, HttpTextRequester, LogConfig } from "../dist/index.js";

describe("HttpTextRequester and HttpJsonRequester", () => {
    beforeEach(() => {
        resetCoreLogForTests();
        CoreLog.configure(LogConfig.createDefault());
        setHttpTransportForTests(null);
    });

    afterEach(() => {
        setHttpTransportForTests(null);
        resetCoreLogForTests();
    });

    it("retries transient and timeout failures and parses JSON responses", async () => {
        let attempts = 0;
        const logMessages = [];
        setHttpTransportForTests(async () => {
            attempts += 1;
            if (attempts === 1) {
                throw new HttpRequestTimeoutError("Request timed out");
            }
            if (attempts === 2) {
                throw new Error("HTTP 503 Service Unavailable");
            }
            return JSON.stringify({ ok: true, version: "0.3.0" });
        });

        const data = await HttpJsonRequester.requestJson("https://example.com/config.json", {
            retryCount: 2,
            retryIntervalMs: 5,
            requestLogger: (msg) => logMessages.push(msg),
        });

        assert.equal(attempts, 3);
        assert.deepEqual(data, { ok: true, version: "0.3.0" });
        assert.ok(logMessages.some((m) => m.includes("timeout")));
        assert.ok(logMessages.some((m) => m.includes("success")));
    });

    it("throws descriptive errors on exhausted retries, invalid JSON, or empty URL", async () => {
        await assert.rejects(() => HttpTextRequester.requestText("   "), /empty or whitespace/);

        setHttpTransportForTests(async () => {
            throw new Error("Network request failed");
        });
        await assert.rejects(
            () => HttpTextRequester.requestText("https://example.com/fail", { retryCount: 1 }),
            /Request failed after 2 attempt\(s\)/,
        );

        setHttpTransportForTests(async () => "{invalid-json");
        await assert.rejects(
            () => HttpJsonRequester.requestJson("https://example.com/bad.json", { retryCount: 0 }),
            /Failed to parse JSON/,
        );
    });
});
