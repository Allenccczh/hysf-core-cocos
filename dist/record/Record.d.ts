/** 定义记录累加后采用的有效期周期。 */
export declare enum RecordType {
    /** 永久有效，截止时间为 0。 */
    Normal = 0,
    /** 有效到下一个设备本地零点。 */
    Day = 1,
    /** 有效到下一个设备本地周一零点。 */
    Week = 2,
    /** 有效到下个月首日的设备本地零点。 */
    Month = 3
}
export interface RecordChangeEvent {
    readonly key: string;
    readonly customKey: string;
    readonly value: number;
    readonly deadline: number;
}
export declare function tryParseRecordState(serialized: string | null): {
    value: number;
    deadline: number;
} | null;
export declare class CoreRecord {
    readonly key: string;
    readonly customKey: string;
    private readonly m_storageKey;
    private readonly m_onChanged;
    private m_value;
    private m_deadline;
    constructor(key: string, customKey: string, storageKey: string, value: number, deadline: number, onChanged: (event: RecordChangeEvent) => void);
    getValue(): number;
    increment(type?: RecordType, count?: number): void;
    reset(deadline: number, value: number): void;
    private isValidAt;
    private persistAndCommit;
}
