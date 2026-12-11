import { sys } from "cc";

export interface LocalStorageBackend {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

let m_storageOverride: LocalStorageBackend | null = null;

// 校验存储键非空且非纯空白。
function validateKey(key: string): void {
    if (typeof key !== "string" || key.trim().length === 0) {
        throw new Error("LocalStorage key must not be empty or whitespace.");
    }
}

// 获取底层存储后端，优先使用 Cocos sys.localStorage，其次回退到全局 localStorage。
function getStorageBackend(): LocalStorageBackend | null {
    if (m_storageOverride !== null) {
        return m_storageOverride;
    }
    if (sys?.localStorage) {
        return sys.localStorage;
    }
    const globalStorage = (globalThis as { localStorage?: LocalStorageBackend }).localStorage;
    return globalStorage ?? null;
}

// 统一封装小游戏与浏览器的基础类型本地键值存储；仅适用于非敏感数据。
export class LocalStorage {
    public static setString(key: string, value: string): void {
        validateKey(key);
        if (typeof value !== "string") {
            throw new TypeError("LocalStorage.setString() value must be a string.");
        }
        getStorageBackend()?.setItem(key, value);
    }

    public static getString(key: string): string | null {
        validateKey(key);
        try {
            const value = getStorageBackend()?.getItem(key);
            return typeof value === "string" ? value : null;
        } catch {
            return null;
        }
    }

    public static setInt(key: string, value: number): void {
        validateKey(key);
        if (!Number.isInteger(value)) {
            throw new RangeError(`LocalStorage.setInt() requires a finite integer. Received: ${value}.`);
        }
        this.setString(key, String(value));
    }

    public static getInt(key: string): number | null {
        const raw = this.getString(key);
        if (raw === null || raw.trim().length === 0) {
            return null;
        }
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
    }

    public static setNumber(key: string, value: number): void {
        validateKey(key);
        if (!Number.isFinite(value)) {
            throw new RangeError(`LocalStorage.setNumber() requires a finite number. Received: ${value}.`);
        }
        this.setString(key, String(value));
    }

    public static getNumber(key: string): number | null {
        const raw = this.getString(key);
        if (raw === null || raw.trim().length === 0) {
            return null;
        }
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
    }

    public static setBool(key: string, value: boolean): void {
        validateKey(key);
        this.setString(key, value ? "1" : "0");
    }

    public static getBool(key: string): boolean | null {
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

    public static hasKey(key: string): boolean {
        return this.getString(key) !== null;
    }

    public static deleteKey(key: string): void {
        validateKey(key);
        try {
            getStorageBackend()?.removeItem(key);
        } catch {
            // 存储不可用或键不存在时保持静默。
        }
    }
}

// 仅供内部单元测试替换存储后端，不从包根导出。
export function setLocalStorageBackendForTests(backend: LocalStorageBackend | null): void {
    m_storageOverride = backend;
}
