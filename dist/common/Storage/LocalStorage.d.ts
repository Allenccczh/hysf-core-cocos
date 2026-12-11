export interface LocalStorageBackend {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export declare class LocalStorage {
    static setString(key: string, value: string): void;
    static getString(key: string): string | null;
    static setInt(key: string, value: number): void;
    static getInt(key: string): number | null;
    static setNumber(key: string, value: number): void;
    static getNumber(key: string): number | null;
    static setBool(key: string, value: boolean): void;
    static getBool(key: string): boolean | null;
    static hasKey(key: string): boolean;
    static deleteKey(key: string): void;
}
export declare function setLocalStorageBackendForTests(backend: LocalStorageBackend | null): void;
