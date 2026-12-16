var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { HttpTextRequester } from "./HttpTextRequester.js";
function parseJson(url, text) {
    try {
        return JSON.parse(text);
    }
    catch (error) {
        // 部分宿主的解析异常包含原始响应片段，不向日志传递这些内容。
        const kind = error instanceof Error ? error.name : "Invalid JSON";
        throw new Error(`Failed to parse JSON from "${url.split(/[?#]/, 1)[0]}": ${kind}`);
    }
}
// 只接受有符号 32 位整数。
export function isInt32(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}
// JSON.parse 会把 0.0 和 1e2 转成整数。只检查目标对象的原始字段，跳过字符串和其他嵌套对象。
export function requireInteger(text, name, value, parent) {
    const message = `响应缺少有效的整数字段 ${name}。`;
    if (!isInt32(value)) {
        throw new Error(message);
    }
    const tokens = /"((?:[^"\\]|\\.)*)"(\s*:\s*)?|[{}\[\]]/g;
    let depth = 0;
    let parentStart = -1;
    let inTarget = !parent;
    let found = false;
    for (let token = tokens.exec(text); token; token = tokens.exec(text)) {
        const first = token[0][0];
        if (first === "{" || first === "[") {
            depth++;
            if (parent && depth === 2)
                inTarget = first === "{" && token.index === parentStart;
        }
        else if (first === "}" || first === "]") {
            depth--;
        }
        else if (token[2]) {
            const key = token[1].includes("\\") ? JSON.parse('"' + token[1] + '"') : token[1];
            if (parent && depth === 1 && key === parent)
                parentStart = tokens.lastIndex;
            if (inTarget && depth === (parent ? 2 : 1) && key === name) {
                const integer = /^-?\d+\s*(?=[,}])/.exec(text.slice(tokens.lastIndex));
                if (found || !integer || Number(integer[0]) !== value)
                    throw new Error(message);
                found = true;
            }
        }
    }
    if (!found)
        throw new Error(message);
}
// Portal 和游戏服共用 JSON POST、业务码校验，原文仅供内部校验其他协议字段。
export function requestAck(url, data, timeoutMs, retryCount, options) {
    return __awaiter(this, void 0, void 0, function* () {
        const text = yield HttpTextRequester.requestText(url, Object.assign(Object.assign({}, options), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), timeoutMs,
            retryCount }));
        const ack = parseJson(url, text);
        requireInteger(text, "code", ack === null || ack === void 0 ? void 0 : ack.code);
        return { ack, text };
    });
}
// 基于 HttpTextRequester 的 JSON 请求工具，自动解析响应文本并保留 URL 诊断信息。
export class HttpJsonRequester {
    static requestJson(url, options) {
        return __awaiter(this, void 0, void 0, function* () {
            return parseJson(url, yield HttpTextRequester.requestText(url, options));
        });
    }
}
