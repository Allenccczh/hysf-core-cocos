import { EventBus } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { CoreRecord, tryParseRecordState } from "./Record.js";
const STORAGE_PREFIX = "hysf.record.v1:";
// 构造避免键碰撞的内部存储键。
function buildStorageKey(key, customKey) {
    return `${STORAGE_PREFIX}${encodeURIComponent(key)}:${encodeURIComponent(customKey)}`;
}
// 统一管理所有本地周期记录实例的创建、会话缓存与变更通知。
export class RecordControl extends Singleton {
    constructor() {
        super();
        this.m_records = new Map();
        this.m_events = new EventBus();
    }
    // 取得 key + customKey 对应的唯一 CoreRecord 实例，首次访问从 LocalStorage 惰性恢复。
    getRecord(key, customKey = "") {
        var _a, _b;
        if (typeof key !== "string" || key.trim().length === 0) {
            throw new Error("Record key must not be empty or whitespace.");
        }
        if (typeof customKey !== "string") {
            throw new TypeError("Record customKey must be a string.");
        }
        const storageKey = buildStorageKey(key, customKey);
        const existing = this.m_records.get(storageKey);
        if (existing) {
            return existing;
        }
        const parsed = tryParseRecordState(LocalStorage.getString(storageKey));
        const record = new CoreRecord(key, customKey, storageKey, (_a = parsed === null || parsed === void 0 ? void 0 : parsed.value) !== null && _a !== void 0 ? _a : 0, (_b = parsed === null || parsed === void 0 ? void 0 : parsed.deadline) !== null && _b !== void 0 ? _b : 0, (event) => this.notifyChanged(event));
        this.m_records.set(storageKey, record);
        return record;
    }
    // 订阅任意记录发生 increment 或 reset 后的变更通知，返回退订函数。
    onChange(listener) {
        return this.m_events.subscribe("changed", listener);
    }
    notifyChanged(event) {
        try {
            this.m_events.publish("changed", event);
        }
        catch (error) {
            CoreLog.warn(LogCategory.Stage, "[Core.Record] 处理记录变更通知异常。", error);
        }
    }
}
// 仅供内部单元测试重置 RecordControl 缓存，不从包根导出。
export function resetRecordControlForTests() {
    RecordControl.clearInstance();
}
