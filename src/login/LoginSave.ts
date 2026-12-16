import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { isInt32 } from "../net/HttpJsonRequester.js";

export interface LoginRecord {
    readonly key: string;
    readonly customKey: string;
    readonly value: number;
    readonly deadline: number;
}

export interface LoginSave {
    readonly isNew: boolean | null;
    readonly stage: number | null;
    readonly recordList: readonly LoginRecord[] | null;
}

// 已通过 JSON.parse 的响应仍可能有重复键或被解析为整数的浮点字面量。
function readData(text: string): Record<string, unknown> {
    const objects: Set<string>[] = [];
    const sanitized = text.replace(/"(?:[^"\\]|\\.)*"(?:\s*:)?|[{}]|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g, token => {
        if (token === "{") objects.push(new Set());
        else if (token === "}") objects.pop();
        else if (token.endsWith(":")) {
            const key = JSON.parse(token.slice(0, -1));
            const keys = objects[objects.length - 1];
            if (keys.has(key)) throw new Error("登录响应有重复字段。");
            keys.add(key);
        } else if (token[0] !== '"' && /[.Ee]/.test(token)) {
            return "null";
        }
        return token;
    });
    return JSON.parse(sanitized).data;
}

// 排除数组和空值。
function isObject(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

// 任一条记录不完整时停用整个 Record 合并，避免把解析失败当成云档为空。
function readRecords(groups: unknown): readonly LoginRecord[] | null {
    if (!isObject(groups)) return null;
    const records: LoginRecord[] = [];
    for (const key of Object.keys(groups)) {
        const customs = groups[key];
        if (!key.trim() || !isObject(customs) || !Object.keys(customs).length) return null;
        for (const customKey of Object.keys(customs)) {
            const state = customs[customKey];
            if (!isObject(state)) return null;
            const { value, deadline } = state;
            if (!isInt32(value) || !isInt32(deadline) || deadline < 0) return null;
            records.push(Object.freeze({ key, customKey, value, deadline }));
        }
    }
    return Object.freeze(records);
}

// 独立解析两个模块。旧服只返回 id 时两者都不可用。
export function readLoginSave(text: string): LoginSave {
    try {
        const data = readData(text);
        const isNew = typeof data.isNew === "boolean" ? data.isNew : null;
        return {
            isNew,
            stage: isInt32(data.stage) && data.stage > 0 ? data.stage : null,
            recordList: data.recordList === undefined && isNew !== null ? Object.freeze([]) : readRecords(data.recordList),
        };
    } catch (error) {
        CoreLog.warn(LogCategory.Login, "[LoginService] 登录存档解析失败，保留本地数据。", error);
        return { isNew: null, stage: null, recordList: null };
    }
}
