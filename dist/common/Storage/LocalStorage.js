import { sys } from "cc";
let m_storageOverride = null;
// 校验存储键非空且非纯空白。
function validateKey(key) {
    if (typeof key !== "string" || key.trim().length === 0) {
        throw new Error("LocalStorage key must not be empty or whitespace.");
    }
}
// 获取底层存储后端，优先使用 Cocos sys.localStorage，其次回退到全局 localStorage。
function getStorageBackend() {
    if (m_storageOverride !== null) {
        return m_storageOverride;
    }
    if (sys === null || sys === void 0 ? void 0 : sys.localStorage) {
        return sys.localStorage;
    }
    const globalStorage = globalThis.localStorage;
    return globalStorage !== null && globalStorage !== void 0 ? globalStorage : null;
}
// 统一封装小游戏与浏览器的基础类型本地键值存储；仅适用于非敏感数据。
export class LocalStorage {
    static setString(key, value) {
        var _a;
        validateKey(key);
        if (typeof value !== "string") {
            throw new TypeError("LocalStorage.setString() value must be a string.");
        }
        (_a = getStorageBackend()) === null || _a === void 0 ? void 0 : _a.setItem(key, value);
    }
    static getString(key) {
        var _a;
        validateKey(key);
        try {
            const value = (_a = getStorageBackend()) === null || _a === void 0 ? void 0 : _a.getItem(key);
            return typeof value === "string" ? value : null;
        }
        catch (_b) {
            return null;
        }
    }
    static setInt(key, value) {
        validateKey(key);
        if (!Number.isInteger(value)) {
            throw new RangeError(`LocalStorage.setInt() requires a finite integer. Received: ${value}.`);
        }
        this.setString(key, String(value));
    }
    static getInt(key) {
        const raw = this.getString(key);
        if (raw === null || raw.trim().length === 0) {
            return null;
        }
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
    }
    static setNumber(key, value) {
        validateKey(key);
        if (!Number.isFinite(value)) {
            throw new RangeError(`LocalStorage.setNumber() requires a finite number. Received: ${value}.`);
        }
        this.setString(key, String(value));
    }
    static getNumber(key) {
        const raw = this.getString(key);
        if (raw === null || raw.trim().length === 0) {
            return null;
        }
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
    }
    static setBool(key, value) {
        validateKey(key);
        this.setString(key, value ? "1" : "0");
    }
    static getBool(key) {
        const raw = this.getString(key);
        if (raw === null || raw.trim().length === 0) {
            return null;
        }
        if (raw === "true") {
            return true;
        }
        if (raw === "false") {
            return false;
        }
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) {
            return null;
        }
        return parsed !== 0;
    }
    static hasKey(key) {
        return this.getString(key) !== null;
    }
    static deleteKey(key) {
        var _a;
        validateKey(key);
        try {
            (_a = getStorageBackend()) === null || _a === void 0 ? void 0 : _a.removeItem(key);
        }
        catch (_b) {
            // 存储不可用或键不存在时保持静默。
        }
    }
}
// 仅供内部单元测试替换存储后端，不从包根导出。
export function setLocalStorageBackendForTests(backend) {
    m_storageOverride = backend;
}
