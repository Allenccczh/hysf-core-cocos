import type { HttpRequestOptions } from "./HttpTextRequester.js";
export type JsonValue = string | number | boolean | null | JsonObject | JsonArray;
export interface JsonObject {
    [key: string]: JsonValue;
}
export interface JsonArray extends Array<JsonValue> {
}
export declare class HttpJsonRequester {
    static requestJson<T = JsonValue>(url: string, options?: HttpRequestOptions): Promise<T>;
}
