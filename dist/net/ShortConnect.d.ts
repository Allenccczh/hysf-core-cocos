import type { RequestSignal } from "./RequestSignal.js";
export interface BaseAck {
    code: number;
    msg?: string;
}
export declare class ShortConnectError extends Error {
    readonly code: number;
    constructor(code: number, msg: string);
}
export declare function ensureServerInitialized(): void;
export declare function requestServerSuccess<T extends BaseAck>(data: object, urlSuffix: string, needRetry: boolean | number, signal?: RequestSignal, retryIntervalMs?: number): Promise<{
    ack: T;
    text: string;
}>;
export declare class ShortConnect {
    static initialize(serverUrl: string): void;
    static sendRequest<T extends BaseAck = any>(data: object, callback: ((ack: T) => void) | null, urlSuffix: string, needRetry?: boolean): void;
    static sendRequestAsync<T extends BaseAck = any>(data: object, urlSuffix: string, needRetry?: boolean): Promise<T>;
}
