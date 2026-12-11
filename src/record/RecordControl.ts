import { EventBus } from "../common/Events/EventBus.js";
import type { EventUnsubscribe } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { CoreRecord, tryParseRecordState } from "./Record.js";
import type { RecordChangeEvent } from "./Record.js";

const STORAGE_PREFIX = "hysf.record.v1:";

interface RecordEventMap {
    changed: RecordChangeEvent;
}

// 构造避免键碰撞的内部存储键。
function buildStorageKey(key: string, customKey: string): string {
    return `${STORAGE_PREFIX}${encodeURIComponent(key)}:${encodeURIComponent(customKey)}`;
}

// 统一管理所有本地周期记录实例的创建、会话缓存与变更通知。
export class RecordControl extends Singleton {
    private readonly m_records = new Map<string, CoreRecord>();
    private readonly m_events = new EventBus<RecordEventMap>();

    protected constructor() {
        super();
    }

    // 取得 key + customKey 对应的唯一 CoreRecord 实例，首次访问从 LocalStorage 惰性恢复。
    public getRecord(key: string, customKey = ""): CoreRecord {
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
        const record = new CoreRecord(
            key,
            customKey,
            storageKey,
            parsed?.value ?? 0,
            parsed?.deadline ?? 0,
            (event) => this.notifyChanged(event),
        );
        this.m_records.set(storageKey, record);
        return record;
    }

    // 订阅任意记录发生 increment 或 reset 后的变更通知，返回退订函数。
    public onChange(listener: (event: RecordChangeEvent) => void): EventUnsubscribe {
        return this.m_events.subscribe("changed", listener);
    }

    private notifyChanged(event: RecordChangeEvent): void {
        try {
            this.m_events.publish("changed", event);
        } catch (error) {
            CoreLog.warn(LogCategory.Stage, "[Core.Record] 处理记录变更通知异常。", error);
        }
    }
}

// 仅供内部单元测试重置 RecordControl 缓存，不从包根导出。
export function resetRecordControlForTests(): void {
    RecordControl.clearInstance();
}
