import { HttpTextRequester } from "./HttpTextRequester.js";
import type { HttpRequestOptions } from "./HttpTextRequester.js";

export type JsonValue = string | number | boolean | null | JsonObject | JsonArray;
export interface JsonObject {
    [key: string]: JsonValue;
}
export interface JsonArray extends Array<JsonValue> {}

// 基于 HttpTextRequester 的 JSON 请求工具，自动解析响应文本并保留 URL 诊断信息。
export class HttpJsonRequester {
    public static async requestJson<T = JsonValue>(url: string, options?: HttpRequestOptions): Promise<T> {
        const text = await HttpTextRequester.requestText(url, options);
        try {
            return JSON.parse(text) as T;
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new Error(`Failed to parse JSON from "${url}": ${detail}`);
        }
    }
}
