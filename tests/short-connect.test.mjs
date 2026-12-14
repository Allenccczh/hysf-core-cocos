import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { CoreLog, HttpRequestTimeoutError, LogConfig, ShortConnect, ShortConnectError } from "../dist/index.js";
import { setHttpTransportForTests } from "../dist/net/HttpTextRequester.js";
import { resetCoreLogForTests } from "../dist/log/CoreLog.js";

describe("ShortConnect", () => {
    beforeEach(() => {
        CoreLog.configure(LogConfig.createDefault());
        ShortConnect.initialize("https://game.test///");
    });

    afterEach(() => {
        setHttpTransportForTests(null);
        resetCoreLogForTests();
    });

    for (const code of [0, 1, -1]) {
        it(`双入口共享请求，code=${code} 时分别交付业务结果`, async () => {
            const response = { code, msg: "result", data: { id: 12 } };
            let attempts = 0;
            setHttpTransportForTests(async (url, options) => {
                attempts++;
                assert.equal(url, "https://game.test/sc_login");
                assert.equal(options.method, "POST");
                assert.equal(options.headers["Content-Type"], "application/json");
                assert.deepEqual(JSON.parse(options.body), { platform: 1 });
                assert.equal(options.timeoutMs, 5000);
                assert.equal(options.retryCount, 4);
                return JSON.stringify(response);
            });
            const received = [];
            ShortConnect.sendRequest({ platform: 1 }, ack => received.push(ack), "/sc_login", true);
            assert.deepEqual(received, []);
            const request = ShortConnect.sendRequestAsync({ platform: 1 }, "sc_login", true);
            if (code === 0) {
                assert.deepEqual(await request, response);
            } else {
                await assert.rejects(request, e => e instanceof ShortConnectError && e.code === code && e.message === "result");
            }
            await new Promise(resolve => setImmediate(resolve));
            assert.deepEqual(received, [response]);
            assert.equal(attempts, 2);
        });
    }

    it("协议错误不会重试或回调，回调异常不会重发", async (t) => {
        const logs = t.mock.method(CoreLog, "error", () => {});
        let count = 0;
        let callbacks = 0;
        for (const text of ["{}", "null", '{"code":null}', '{"code":"0"}', '{"data":{"code":0}}', "{"]) {
            setHttpTransportForTests(async () => { count++; return text; });
            ShortConnect.sendRequest({}, () => callbacks++, "/x", true);
            await assert.rejects(ShortConnect.sendRequestAsync({}, "/x", true));
        }
        setHttpTransportForTests(async () => { count++; return '{"code":0}'; });
        ShortConnect.sendRequest({}, null, "/x");
        ShortConnect.sendRequest({}, () => { throw new Error("callback"); }, "/x");
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(callbacks, 0);
        assert.equal(count, 14);
        assert.equal(logs.mock.callCount(), 7);
    });

    it("短连接拒绝非 Int32 格式的顶层业务码，不重试协议错误", async () => {
        let calls = 0;
        for (const code of ["0.0", "0e0", "2147483648", "-2147483649"]) {
            setHttpTransportForTests(async () => { calls++; return `{"data":{"code":0},"code":${code}}`; });
            await assert.rejects(ShortConnect.sendRequestAsync({}, "/x", true), /整数字段 code/);
        }
        assert.equal(calls, 4);
        for (const code of [-2147483648, 2147483647]) {
            setHttpTransportForTests(async () => JSON.stringify({ code }));
            await assert.rejects(ShortConnect.sendRequestAsync({}, "/x"),
                error => error instanceof ShortConnectError && error.code === code);
        }
    });

    it("只在传输层重试，保留超时异常类型", async () => {
        let count = 0;
        setHttpTransportForTests(async () => { count++; throw new HttpRequestTimeoutError("timeout"); });
        await assert.rejects(ShortConnect.sendRequestAsync({}, "/x", true), HttpRequestTimeoutError);
        assert.equal(count, 5);
        await assert.rejects(ShortConnect.sendRequestAsync({}, "/x"), HttpRequestTimeoutError);
        assert.equal(count, 6);
    });
});
