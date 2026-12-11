import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { TimeAssit } from "../common/TimeAssit.js";

/** 定义记录累加后采用的有效期周期。 */
export enum RecordType {
    /** 永久有效，截止时间为 0。 */
    Normal = 0,
    /** 有效到下一个设备本地零点。 */
    Day = 1,
    /** 有效到下一个设备本地周一零点。 */
    Week = 2,
    /** 有效到下个月首日的设备本地零点。 */
    Month = 3,
}

export interface RecordChangeEvent {
    readonly key: string;
    readonly customKey: string;
    readonly value: number;
    readonly deadline: number;
}

const STATE_SEPARATOR = "|";

// 解析 LocalStorage 中保存的 "value|deadline" 字符串。
export function tryParseRecordState(serialized: string | null): { value: number; deadline: number } | null {
    if (!serialized) {
        return null;
    }
    const separatorIndex = serialized.indexOf(STATE_SEPARATOR);
    if (
        separatorIndex <= 0
        || separatorIndex !== serialized.lastIndexOf(STATE_SEPARATOR)
        || separatorIndex >= serialized.length - 1
    ) {
        return null;
    }

    const valueText = serialized.slice(0, separatorIndex);
    const deadlineText = serialized.slice(separatorIndex + 1);
    if (!/^-?\d+$/.test(valueText) || !/^\d+$/.test(deadlineText)) {
        return null;
    }

    const parsedValue = Number(valueText);
    const parsedDeadline = Number(deadlineText);
    if (!Number.isSafeInteger(parsedValue) || !Number.isSafeInteger(parsedDeadline)) {
        return null;
    }
    return { value: parsedValue, deadline: parsedDeadline };
}

// 本地整数周期记录对象，只能由 RecordControl 创建与缓存。
export class CoreRecord {
    private readonly m_storageKey: string;
    private readonly m_onChanged: (event: RecordChangeEvent) => void;
    private m_value: number;
    private m_deadline: number;

    public constructor(
        public readonly key: string,
        public readonly customKey: string,
        storageKey: string,
        value: number,
        deadline: number,
        onChanged: (event: RecordChangeEvent) => void,
    ) {
        this.m_storageKey = storageKey;
        this.m_value = value;
        this.m_deadline = deadline;
        this.m_onChanged = onChanged;
    }

    // 取得当前仍在有效期内的记录值；到期时返回 0（不修改存储，不触发回调）。
    public getValue(): number {
        return this.isValidAt(TimeAssit.getCurrentTime()) ? this.m_value : 0;
    }

    // 按指定周期累加记录值并立即持久化；已过期的旧值按 0 参与本次累加。
    public increment(type: RecordType = RecordType.Normal, count = 1): void {
        if (!Number.isInteger(count)) {
            throw new RangeError(`Record.increment() count must be an integer. Received: ${count}.`);
        }

        const currentTime = TimeAssit.getCurrentTime();
        let nextDeadline: number;
        switch (type) {
            case RecordType.Normal:
                nextDeadline = 0;
                break;
            case RecordType.Day:
                nextDeadline = TimeAssit.getNextResetTime(currentTime, 24);
                break;
            case RecordType.Week:
                nextDeadline = TimeAssit.getNextWeekStartTime(currentTime);
                break;
            case RecordType.Month:
                nextDeadline = TimeAssit.getNextMonthStartTime(currentTime);
                break;
            default:
                throw new RangeError(`Unsupported RecordType: ${String(type)}.`);
        }

        const currentValue = this.isValidAt(currentTime) ? this.m_value : 0;
        const nextValue = currentValue + count;
        if (!Number.isSafeInteger(nextValue)) {
            throw new RangeError(`Record value overflow: ${currentValue} + ${count}.`);
        }
        this.persistAndCommit(nextDeadline, nextValue);
    }

    // 用指定的截止时间（Unix 秒，0 表示永久）与整数值完整覆盖记录并立即持久化。
    public reset(deadline: number, value: number): void {
        if (!Number.isSafeInteger(deadline) || deadline < 0) {
            throw new RangeError(`Record.reset() deadline must be a non-negative integer. Received: ${deadline}.`);
        }
        if (!Number.isSafeInteger(value)) {
            throw new RangeError(`Record.reset() value must be a safe integer. Received: ${value}.`);
        }
        this.persistAndCommit(deadline, value);
    }

    private isValidAt(timeSeconds: number): boolean {
        return this.m_deadline === 0 || this.m_deadline > timeSeconds;
    }

    private persistAndCommit(nextDeadline: number, nextValue: number): void {
        LocalStorage.setString(this.m_storageKey, `${nextValue}${STATE_SEPARATOR}${nextDeadline}`);
        this.m_deadline = nextDeadline;
        this.m_value = nextValue;
        this.m_onChanged({
            key: this.key,
            customKey: this.customKey,
            value: this.m_value,
            deadline: this.m_deadline,
        });
    }
}
