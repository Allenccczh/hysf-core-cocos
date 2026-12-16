import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";
import { HttpTransportError, setHttpTransportForTests } from "../dist/net/HttpTextRequester.js";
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
                throw new HttpTransportError("HTTP 503 Service Unavailable");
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

    it("保留实际请求参数，诊断信息不包含 URL 参数或响应内容", async () => {
        const url = "https://example.com/config?token=sensitive";
        const logs = [];
        setHttpTransportForTests(async target => {
            assert.equal(target, url);
            return "private-response";
        });
        await assert.rejects(HttpJsonRequester.requestJson(url, { requestLogger: line => logs.push(line) }),
            error => /Failed to parse JSON/.test(error.message) && !/sensitive|private-response/.test(error.message));
        assert.doesNotMatch(logs.join("\n"), /sensitive|private-response/);
    });

    it("XHR 参数错误立即失败，非 2xx 和网络错误才重试", async () => {
        const previous = globalThis.XMLHttpRequest;
        const cause = new TypeError("bad argument");
        let attempts = 0;
        globalThis.XMLHttpRequest = class {
            open() {
                if (++attempts === 1) throw cause;
            }
            send() {
                if (attempts === 2) return this.onerror();
                this.status = attempts === 3 ? 503 : 200;
                this.responseText = "ok";
                this.onload();
            }
        };
        try {
            await assert.rejects(HttpTextRequester.requestText("https://example.com"), error => error === cause);
            assert.equal(attempts, 1);
            assert.equal(await HttpTextRequester.requestText("https://example.com"), "ok");
            assert.equal(attempts, 4);
        } finally {
            if (previous === undefined) delete globalThis.XMLHttpRequest;
            else globalThis.XMLHttpRequest = previous;
        }
    });

    it("宿主忽略 xhr.timeout 时仍会超时并中止请求", async t => {
        t.mock.timers.enable({ apis: ["setTimeout"] });
        const previous = globalThis.XMLHttpRequest;
        let aborted = 0;
        // 模拟只支持主动中止的小游戏 XHR。
        globalThis.XMLHttpRequest = class {
            // 接收请求参数。
            open() {}
            // 模拟宿主一直没有回包。
            send() {}
            // 记录中止次数并触发宿主回调。
            abort() {
                aborted++;
                this.onabort();
            }
        };
        try {
            const pending = HttpTextRequester.requestText("https://example.com", { timeoutMs: 5000, retryCount: 0 });
            t.mock.timers.tick(5000);
            await assert.rejects(pending, HttpRequestTimeoutError);
            assert.equal(aborted, 1);
        } finally {
            if (previous === undefined) delete globalThis.XMLHttpRequest;
            else globalThis.XMLHttpRequest = previous;
        }
    });

    it("保留重试耗尽时的原始异常，拒绝空地址和无效 JSON", async () => {
        await assert.rejects(() => HttpTextRequester.requestText("   "), /empty or whitespace/);

        for (const cause of [new HttpTransportError("Network request failed"), new HttpRequestTimeoutError("timeout")]) {
            let attempts = 0;
            setHttpTransportForTests(async () => { attempts++; throw cause; });
            await assert.rejects(HttpTextRequester.requestText("https://example.com/fail", { retryCount: 1 }),
                error => error === cause);
            assert.equal(attempts, 2);
        }

        setHttpTransportForTests(async () => "{invalid-json");
        await assert.rejects(
            () => HttpJsonRequester.requestJson("https://example.com/bad.json", { retryCount: 0 }),
            /Failed to parse JSON/,
        );
    });
});
