export interface RequestSignal {
    readonly aborted: boolean;
    addEventListener(type: "abort", listener: () => void): void;
    removeEventListener(type: "abort", listener: () => void): void;
}
export declare class RequestController implements RequestSignal {
    private readonly m_listeners;
    private m_aborted;
    get aborted(): boolean;
    addEventListener(_type: "abort", listener: () => void): void;
    removeEventListener(_type: "abort", listener: () => void): void;
    abort(): void;
}
export declare function checkCanceled(signal?: RequestSignal): void;
export declare function waitFor<T>(task: Promise<T>, signal?: RequestSignal, cancel?: () => void): Promise<T>;
export declare function waitForRetry(ms: number, signal?: RequestSignal): Promise<void>;
