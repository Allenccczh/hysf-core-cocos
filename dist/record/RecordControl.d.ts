import type { EventUnsubscribe } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
import { CoreRecord } from "./Record.js";
import type { RecordChangeEvent } from "./Record.js";
export declare class RecordControl extends Singleton {
    private readonly m_records;
    private readonly m_events;
    private readonly m_stored;
    private readonly m_localLayouts;
    private readonly m_cloudLayouts;
    private readonly m_conflicts;
    private m_index?;
    private m_uploads?;
    private m_session?;
    protected constructor();
    getRecord(key: string, customKey?: string): CoreRecord;
    getLocalValue(key: string, customKey?: string): number | null;
    onCloudRecordsApplied(listener: () => void): EventUnsubscribe;
    onChange(listener: (event: RecordChangeEvent) => void): EventUnsubscribe;
    private getIndex;
    private track;
    private saveIndex;
    private onSaved;
    private canSync;
    private upload;
    private notifyChanged;
}
export declare function resetRecordControlForTests(): void;
