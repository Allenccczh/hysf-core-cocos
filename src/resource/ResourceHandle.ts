// 表示对一份受管资源的独立占用句柄；dispose() 幂等，释放后禁止再访问 asset。
export class ResourceHandle<T> {
    private m_asset: T | undefined;
    private m_onDispose: (() => void) | undefined;
    private m_released = false;

    public constructor(
        public readonly key: string,
        asset: T,
        onDispose: () => void,
    ) {
        this.m_asset = asset;
        this.m_onDispose = onDispose;
    }

    // 指示该句柄是否已释放或因 ResourceManager 关闭而失效。
    public get isReleased(): boolean {
        return this.m_released;
    }

    // 访问句柄持有的资源；释放后访问会抛出异常。
    public get asset(): T {
        if (this.m_released || this.m_asset === undefined) {
            throw new Error(`ResourceHandle "${this.key}" has already been released.`);
        }
        return this.m_asset;
    }

    // 幂等释放本次资源占用。
    public dispose(): void {
        if (this.m_released) {
            return;
        }
        this.m_released = true;
        this.m_asset = undefined;
        const onDispose = this.m_onDispose;
        this.m_onDispose = undefined;
        onDispose?.();
    }

    // 在 ResourceManager 全局关闭时使旧句柄失效而不重复触发单次释放回调。
    public invalidate(): void {
        this.m_released = true;
        this.m_asset = undefined;
        this.m_onDispose = undefined;
    }
}
