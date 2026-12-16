import { EventBus } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { TimeAssit } from "../common/TimeAssit.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { CloudUploadQueue } from "../save/CloudUploadQueue.js";
import { CoreRecord, tryParseRecordState } from "./Record.js";
const STORAGE_PREFIX = "hysf.record.v1:";
const INDEX_KEY = "hysf.record.index.v1";
// 服务端按字段路径保存记录，空 customKey 与命名子记录不可混写。
function validIdentity(key, custom) {
    const invalid = /^[$]|[.\0]/;
    return typeof key === "string" && !!key.trim() && !invalid.test(key)
        && typeof custom === "string" && !invalid.test(custom) && custom !== "value" && custom !== "deadline";
}
// 锁定已有记录的结构，混用两种结构时不由遍历顺序决定覆盖方向。
function rememberLayout(layouts, key, custom) {
    const layout = custom ? "custom" : "plain";
    const previous = layouts.get(key);
    layouts.set(key, previous && previous !== layout ? "mixed" : layout);
}
// 到期的原始记录仍保留在本地，但不会再入队或发送。
function isCurrent(deadline) {
    return deadline === 0 || deadline > TimeAssit.getCurrentTime();
}
// 构造避免键碰撞的内部存储键。
function buildStorageKey(key, customKey) {
    if (!validIdentity(key, customKey)) {
        if (typeof key !== "string" || !key.trim())
            throw new Error("Record key must not be empty or whitespace.");
        if (typeof customKey !== "string")
            throw new TypeError("Record customKey must be a string.");
        throw new Error("Record 键名不符合服务端协议。");
    }
    return `${STORAGE_PREFIX}${encodeURIComponent(key)}:${encodeURIComponent(customKey)}`;
}
// 统一管理所有本地周期记录实例的创建、会话缓存与变更通知。
export class RecordControl extends Singleton {
    constructor() {
        super();
        this.m_records = new Map();
        this.m_events = new EventBus();
        this.m_stored = new Map();
        this.m_localLayouts = new Map();
        this.m_cloudLayouts = new Map();
        this.m_conflicts = new Set();
    }
    // 取得 key + customKey 对应的唯一 CoreRecord 实例，首次访问从 LocalStorage 惰性恢复。
    getRecord(key, customKey = "") {
        var _a, _b;
        const storageKey = buildStorageKey(key, customKey);
        const existing = this.m_records.get(storageKey);
        if (existing) {
            return existing;
        }
        const parsed = tryParseRecordState(LocalStorage.getString(storageKey));
        const record = new CoreRecord(key, customKey, storageKey, (_a = parsed === null || parsed === void 0 ? void 0 : parsed.value) !== null && _a !== void 0 ? _a : 0, (_b = parsed === null || parsed === void 0 ? void 0 : parsed.deadline) !== null && _b !== void 0 ? _b : 0, (event) => {
            this.onSaved(record, Object.freeze(event));
            this.notifyChanged(event);
        });
        this.m_records.set(storageKey, record);
        if (parsed)
            this.onSaved(record, Object.assign({ key, customKey }, parsed));
        return record;
    }
    // 只读预览，不创建实例、登记索引或触发上传。
    getLocalValue(key, customKey = "") {
        const state = tryParseRecordState(LocalStorage.getString(buildStorageKey(key, customKey)));
        return state ? (isCurrent(state.deadline) ? state.value : 0) : null;
    }
    // 订阅首次登录合并完成事件。
    onCloudRecordsApplied(listener) {
        return this.m_events.subscribe("applied", listener);
    }
    // 订阅任意记录发生 increment 或 reset 后的变更通知，返回退订函数。
    onChange(listener) {
        return this.m_events.subscribe("changed", listener);
    }
    // 读取已持久化的键，重启后无需业务逐一打开记录。
    getIndex() {
        if (this.m_index)
            return this.m_index;
        this.m_index = new Map();
        const raw = LocalStorage.getString(INDEX_KEY);
        if (raw) {
            try {
                const entries = JSON.parse(raw);
                if (!Array.isArray(entries))
                    throw new Error("Record 索引必须为数组。");
                for (const entry of entries) {
                    if (!Array.isArray(entry) || !validIdentity(entry[0], entry[1]))
                        continue;
                    const [key, custom] = entry;
                    this.m_index.set(buildStorageKey(key, custom), [key, custom]);
                }
            }
            catch (error) {
                CoreLog.warn(LogCategory.Login, "Record 索引损坏。", error);
            }
        }
        return this.m_index;
    }
    // 跟踪原始值和截止时间。仅首次保存或读到有效旧记录时增加索引。
    track(record, state) {
        this.m_stored.set(record, state);
        const { key, customKey } = record;
        rememberLayout(this.m_localLayouts, key, customKey);
        const index = this.getIndex();
        const id = buildStorageKey(key, customKey);
        if (index.has(id))
            return false;
        index.set(id, [key, customKey]);
        return true;
    }
    // 批量恢复云档时只持久化一次索引。
    saveIndex() {
        // Creator 的数组展开可能把迭代器本身放进数组，导致索引变成 [{}]。
        LocalStorage.setString(INDEX_KEY, JSON.stringify(Array.from(this.getIndex().values())));
    }
    // 在通知业务前先记录本次保存的独立快照。
    onSaved(record, state) {
        if (this.track(record, state))
            this.saveIndex();
        this.upload(record, state);
    }
    // 优先沿用云端结构，新键在首次发送时固定结构。
    canSync(record) {
        const { key, customKey } = record;
        if (this.m_conflicts.has(record))
            return false;
        if (!this.m_cloudLayouts.has(key))
            this.m_cloudLayouts.set(key, this.m_localLayouts.get(key));
        if (this.m_cloudLayouts.get(key) === (customKey ? "custom" : "plain"))
            return true;
        this.m_conflicts.add(record);
        CoreLog.warn(LogCategory.Login, "[Record] 同一 key 混用了空与非空 customKey，仅本地保存。", key, customKey);
        return false;
    }
    // 所有键共享一条队列，出队时再次检查有效期。
    upload(record, state) {
        if (!this.m_session || this.m_session.signal.aborted || !isCurrent(state.deadline) || !this.canSync(record))
            return;
        const { key, customKey, value, deadline } = state;
        this.m_uploads.enqueue({ key, custom: customKey, value, deadline });
    }
    /** @internal 合并原始值和截止时间，保留业务已持有的对象引用。 */
    applyLogin(cloud, session, resume) {
        this.m_session = undefined;
        this.m_uploads = new CloudUploadQueue(session, "/sc_record/updateRecord", request => isCurrent(request.deadline), request => LocalStorage.setString(buildStorageKey(request.key, request.custom) + ".synced", request.value + "|" + request.deadline));
        if (resume) {
            this.m_session = session;
            for (const [record, state] of this.m_stored) {
                const baseline = LocalStorage.getString(buildStorageKey(record.key, record.customKey) + ".synced");
                if (baseline !== state.value + "|" + state.deadline)
                    this.upload(record, state);
            }
            return;
        }
        this.m_cloudLayouts.clear();
        this.m_conflicts.clear();
        for (const [key, custom] of this.getIndex().values())
            this.getRecord(key, custom);
        const remote = new Map();
        for (const item of cloud) {
            if (!validIdentity(item.key, item.customKey)) {
                CoreLog.warn(LogCategory.Login, "[Record] 跳过不符合协议的云端键名。");
                continue;
            }
            rememberLayout(this.m_cloudLayouts, item.key, item.customKey);
            remote.set(this.getRecord(item.key, item.customKey), item);
        }
        let indexChanged = false;
        const pending = new Set();
        for (const [record, incoming] of remote) {
            if (!this.canSync(record))
                continue;
            const local = this.m_stored.get(record);
            const { key, customKey, value, deadline } = incoming;
            const snapshot = buildStorageKey(key, customKey) + ".synced";
            const baseline = LocalStorage.getString(snapshot);
            const state = value + "|" + deadline;
            if (!local || local.value !== value || local.deadline !== deadline) {
                if (local && baseline === state) {
                    pending.add(record);
                    continue;
                }
                record.applyState(deadline, value);
                if (this.track(record, incoming))
                    indexChanged = true;
            }
            if (baseline !== state)
                LocalStorage.setString(snapshot, state);
        }
        if (indexChanged)
            this.saveIndex();
        this.m_session = session;
        for (const [record, state] of this.m_stored) {
            if (!remote.has(record) || pending.has(record))
                this.upload(record, state);
        }
        try {
            this.m_events.publish("applied");
        }
        catch (error) {
            CoreLog.error(LogCategory.Login, "[Record] 云端记录通知失败。", error);
        }
    }
    // 隔离业务监听异常。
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
