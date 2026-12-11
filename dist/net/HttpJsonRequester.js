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
// 基于 HttpTextRequester 的 JSON 请求工具，自动解析响应文本并保留 URL 诊断信息。
export class HttpJsonRequester {
    static requestJson(url, options) {
        return __awaiter(this, void 0, void 0, function* () {
            const text = yield HttpTextRequester.requestText(url, options);
            try {
                return JSON.parse(text);
            }
            catch (error) {
                const detail = error instanceof Error ? error.message : String(error);
                throw new Error(`Failed to parse JSON from "${url}": ${detail}`);
            }
        });
    }
}
