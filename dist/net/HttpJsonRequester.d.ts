import type { HttpRequestOptions } from "./HttpTextRequester.js";
export type JsonValue = string | number | boolean | null | JsonObject | JsonArray;
export interface JsonObject {
    [key: string]: JsonValue;
}
export interface JsonArray extends Array<JsonValue> {
}
export declare function isInt32(value: unknown): value is number;
export declare function requireInteger(text: string, name: string, value: unknown, parent?: string): void;
export declare function requestAck<T extends {
    code: number;
}>(url: string, data: object, timeoutMs: number, retryCount: number, options?: Pick<HttpRequestOptions, "signal" | "retryIntervalMs" | "delayAfterTimeout">): Promise<{
    ack: T;
    text: string;
}>;
export declare class HttpJsonRequester {
    static requestJson<T = JsonValue>(url: string, options?: HttpRequestOptions): Promise<T>;
}
