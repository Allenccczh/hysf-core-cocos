import type { EventUnsubscribe } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
import { CoreRecord } from "./Record.js";
import type { RecordChangeEvent } from "./Record.js";
export declare class RecordControl extends Singleton {
    private readonly m_records;
    private readonly m_events;
    protected constructor();
    getRecord(key: string, customKey?: string): CoreRecord;
    onChange(listener: (event: RecordChangeEvent) => void): EventUnsubscribe;
    private notifyChanged;
}
export declare function resetRecordControlForTests(): void;
