export declare class ResourceHandle<T> {
    readonly key: string;
    private m_asset;
    private m_onDispose;
    private m_released;
    constructor(key: string, asset: T, onDispose: () => void);
    get isReleased(): boolean;
    get asset(): T;
    dispose(): void;
    invalidate(): void;
}
