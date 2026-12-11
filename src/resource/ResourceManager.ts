import {
    AnimationClip,
    assetManager,
    AudioClip,
    director,
    instantiate,
    isValid,
    Material,
    Prefab,
    SpriteAtlas,
    SpriteFrame,
    Texture2D,
} from "cc";
import type { Asset, AssetManager, Constructor, ImageAsset, Node, Scene } from "cc";
import { Singleton } from "../common/Singletons/Singleton.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { NodePool } from "../pool/NodePool.js";
import type { NodePoolOptions } from "../pool/NodePool.js";
import { ResourceHandle } from "./ResourceHandle.js";

interface BundleAssetEntry<T extends Asset = Asset> {
    readonly key: string;
    readonly bundleName: string;
    readonly assetPath: string;
    readonly assetType: Constructor<T>;
    readonly asset: T;
    refCount: number;
    readonly handles: Set<ResourceHandle<T>>;
}

interface RemoteSpriteEntry {
    readonly url: string;
    readonly spriteFrame: SpriteFrame;
    readonly texture: Texture2D;
    refCount: number;
    readonly handles: Set<ResourceHandle<SpriteFrame>>;
}

interface ManagedPoolEntry {
    readonly key: string;
    readonly bundleName: string;
    readonly path: string;
    readonly options: NodePoolOptions;
    prefabHandle: ResourceHandle<Prefab> | null;
    pool: NodePool | null;
    loadPromise: Promise<NodePool> | null;
    inFlightCount: number;
    shuttingDown: boolean;
}

type ManagedNodeOwnership =
    | { readonly kind: "standalone"; readonly handle: ResourceHandle<Prefab> }
    | { readonly kind: "pooled"; readonly poolEntry: ManagedPoolEntry };

// 校验字符串参数非空且非纯空白。
function validateNonEmpty(value: string, label: string): string {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error(`${label} must not be empty or whitespace.`);
    }
    return value;
}

// 为 SpriteFrame 补齐 Cocos 子资源路径后缀。
function normalizeSubAssetPath(path: string, suffix: string): string {
    return path.endsWith(suffix) ? path : `${path}${suffix}`;
}

// 检查 SpriteAtlas 及其内部精灵帧映射是否仍有效。
function isSpriteAtlasValid(atlas: SpriteAtlas | null | undefined): boolean {
    if (!atlas || !isValid(atlas, true)) {
        return false;
    }
    const raw = atlas as unknown as { spriteFrames?: unknown; _spriteFrames?: unknown };
    if ("spriteFrames" in raw && raw.spriteFrames == null) {
        return false;
    }
    if ("_spriteFrames" in raw && raw._spriteFrames == null) {
        return false;
    }
    return true;
}

// 统一管理 Cocos AssetManager.Bundle 资源句柄、远程图片、Prefab 实例、托管节点池与 Single 场景切换。
export class ResourceManager extends Singleton {
    private readonly m_loadingBundles = new Map<string, Promise<AssetManager.Bundle>>();
    private readonly m_bundleAssets = new Map<string, BundleAssetEntry>();
    private readonly m_loadingBundleAssets = new Map<string, Promise<BundleAssetEntry>>();
    private readonly m_remoteSprites = new Map<string, RemoteSpriteEntry>();
    private readonly m_loadingRemoteSprites = new Map<string, Promise<RemoteSpriteEntry>>();
    private readonly m_managedPools = new Map<string, ManagedPoolEntry>();
    private readonly m_managedNodes = new Map<Node, ManagedNodeOwnership>();
    private m_sceneTransitionInProgress = false;
    private m_generation = 0;

    protected constructor() {
        super();
    }

    // 加载或复用已加载的 AssetManager.Bundle，并发请求自动合并。
    public loadBundleAsync(bundleName: string): Promise<AssetManager.Bundle> {
        validateNonEmpty(bundleName, "bundleName");
        const existing = assetManager.getBundle(bundleName);
        if (existing) {
            return Promise.resolve(existing);
        }

        const inFlight = this.m_loadingBundles.get(bundleName);
        if (inFlight) {
            return inFlight;
        }

        const promise = new Promise<AssetManager.Bundle>((resolve, reject) => {
            assetManager.loadBundle(bundleName, (error, bundle) => {
                this.m_loadingBundles.delete(bundleName);
                if (error || !bundle) {
                    const err = error ?? new Error(`Failed to load bundle "${bundleName}".`);
                    CoreLog.error(LogCategory.Resource, `[Core.Resource] loadBundle failed: ${bundleName}`, err);
                    reject(err);
                    return;
                }
                CoreLog.log(LogCategory.Resource, `[Core.Resource] loadBundle succeeded: ${bundleName}`);
                resolve(bundle);
            });
        });

        this.m_loadingBundles.set(bundleName, promise);
        return promise;
    }

    // 预加载指定 Bundle 内的资源（不增加句柄引用计数）。
    public async preloadAssetAsync<T extends Asset>(
        bundleName: string,
        path: string,
        type: Constructor<T>,
    ): Promise<void> {
        validateNonEmpty(bundleName, "bundleName");
        validateNonEmpty(path, "path");
        const bundle = await this.loadBundleAsync(bundleName);
        await new Promise<void>((resolve, reject) => {
            bundle.preload(path, type, (error) => {
                if (error) {
                    CoreLog.warn(LogCategory.Resource, `[Core.Resource] preloadAsset failed: ${bundleName}/${path}`, error);
                    reject(error);
                    return;
                }
                resolve();
            });
        });
    }

    // 泛型加载指定 Bundle 与类型的资源，并返回调用方独占的幂等 ResourceHandle<T>。
    public async getAssetAsync<T extends Asset>(
        bundleName: string,
        path: string,
        type: Constructor<T>,
    ): Promise<ResourceHandle<T>> {
        validateNonEmpty(bundleName, "bundleName");
        validateNonEmpty(path, "path");
        const typeKey = type.name || "Asset";
        const key = `${bundleName}|${path}|${typeKey}`;

        const cached = this.m_bundleAssets.get(key) as BundleAssetEntry<T> | undefined;
        if (cached) {
            if (type === (SpriteAtlas as unknown as Constructor<T>) && !isSpriteAtlasValid(cached.asset as unknown as SpriteAtlas)) {
                this.evictBundleEntry(cached, "invalid SpriteAtlas cache");
            } else {
                return this.createBundleHandle(cached);
            }
        }

        let loading = this.m_loadingBundleAssets.get(key) as Promise<BundleAssetEntry<T>> | undefined;
        if (!loading) {
            loading = this.loadBundleEntryInternal(key, bundleName, path, type);
            this.m_loadingBundleAssets.set(key, loading as Promise<BundleAssetEntry>);
        }

        const entry = await loading;
        if (type === (SpriteAtlas as unknown as Constructor<T>) && !isSpriteAtlasValid(entry.asset as unknown as SpriteAtlas)) {
            this.evictBundleEntry(entry, "invalid SpriteAtlas after load");
            throw new Error(`Loaded SpriteAtlas is invalid: ${bundleName}/${path}`);
        }
        return this.createBundleHandle(entry);
    }

    public getPrefabAsync(bundleName: string, path: string): Promise<ResourceHandle<Prefab>> {
        return this.getAssetAsync(bundleName, path, Prefab);
    }

    public getSpriteFrameAsync(bundleName: string, path: string): Promise<ResourceHandle<SpriteFrame>> {
        validateNonEmpty(path, "path");
        return this.getAssetAsync(bundleName, normalizeSubAssetPath(path, "/spriteFrame"), SpriteFrame);
    }

    public getTextureAsync(bundleName: string, path: string): Promise<ResourceHandle<Texture2D>> {
        validateNonEmpty(path, "path");
        return this.getAssetAsync(bundleName, normalizeSubAssetPath(path, "/texture"), Texture2D);
    }

    public getAtlasAsync(bundleName: string, path: string): Promise<ResourceHandle<SpriteAtlas>> {
        return this.getAssetAsync(bundleName, path, SpriteAtlas);
    }

    public getAudioClipAsync(bundleName: string, path: string): Promise<ResourceHandle<AudioClip>> {
        return this.getAssetAsync(bundleName, path, AudioClip);
    }

    public getAnimationClipAsync(bundleName: string, path: string): Promise<ResourceHandle<AnimationClip>> {
        return this.getAssetAsync(bundleName, path, AnimationClip);
    }

    public getMaterialAsync(bundleName: string, path: string): Promise<ResourceHandle<Material>> {
        return this.getAssetAsync(bundleName, path, Material);
    }

    // 下载并缓存远程图片为 SpriteFrame，返回可幂等释放的句柄；最后一份释放时销毁纹理。
    public async getRemoteSpriteFrameAsync(url: string): Promise<ResourceHandle<SpriteFrame>> {
        validateNonEmpty(url, "url");
        const cached = this.m_remoteSprites.get(url);
        if (cached) {
            return this.createRemoteSpriteHandle(cached);
        }

        let loading = this.m_loadingRemoteSprites.get(url);
        if (!loading) {
            const startGeneration = this.m_generation;
            loading = new Promise<RemoteSpriteEntry>((resolve, reject) => {
                assetManager.loadRemote<ImageAsset>(url, { cacheEnabled: true }, (error, imageAsset) => {
                    this.m_loadingRemoteSprites.delete(url);
                    if (error || !imageAsset) {
                        const err = error ?? new Error(`Failed to load remote image: ${url}`);
                        CoreLog.error(LogCategory.Resource, `[Core.Resource] loadRemote failed: ${url}`, err);
                        reject(err);
                        return;
                    }
                    if (this.m_generation !== startGeneration) {
                        reject(new Error(`ResourceManager was disposed while loading remote image: ${url}`));
                        return;
                    }
                    const texture = new Texture2D();
                    texture.image = imageAsset;
                    const spriteFrame = new SpriteFrame();
                    spriteFrame.texture = texture;
                    const entry: RemoteSpriteEntry = {
                        url,
                        spriteFrame,
                        texture,
                        refCount: 0,
                        handles: new Set(),
                    };
                    this.m_remoteSprites.set(url, entry);
                    CoreLog.log(LogCategory.Resource, `[Core.Resource] loadRemote succeeded: ${url}`);
                    resolve(entry);
                });
            });
            this.m_loadingRemoteSprites.set(url, loading);
        }

        const entry = await loading;
        return this.createRemoteSpriteHandle(entry);
    }

    // 从已加载的 SpriteAtlas 中安全取得指定名称的精灵帧。
    public static getSpriteFrameFromAtlas(atlas: SpriteAtlas | null, spriteName: string): SpriteFrame | null {
        if (!atlas || !spriteName) {
            return null;
        }
        const frame = atlas.getSpriteFrame(spriteName);
        if (!frame) {
            CoreLog.warn(LogCategory.Resource, `[Core.Resource] SpriteFrame not found in atlas: ${spriteName}`);
            return null;
        }
        return frame;
    }

    // 登记按 bundle + path 托管的节点对象池；不立即加载 Prefab，首次预热或获取时惰性加载。
    public registerNodePool(bundleName: string, path: string, options: NodePoolOptions): void {
        validateNonEmpty(bundleName, "bundleName");
        validateNonEmpty(path, "path");
        if (!Number.isInteger(options.capacity) || options.capacity <= 0) {
            throw new RangeError(`NodePool capacity must be a positive integer. Received: ${options.capacity}.`);
        }

        const key = `${bundleName}|${path}`;
        if (this.m_managedPools.has(key)) {
            throw new Error(`NodePool is already registered or shutting down for "${bundleName}/${path}".`);
        }

        this.m_managedPools.set(key, {
            key,
            bundleName,
            path,
            options,
            prefabHandle: null,
            pool: null,
            loadPromise: null,
            inFlightCount: 0,
            shuttingDown: false,
        });
        CoreLog.log(LogCategory.Pool, `[Core.Resource] registerNodePool: ${bundleName}/${path}, capacity=${options.capacity}.`);
    }

    // 查询指定 bundle + path 是否存在允许获取的活动托管池。
    public hasNodePool(bundleName: string, path: string): boolean {
        const entry = this.m_managedPools.get(`${bundleName}|${path}`);
        return entry !== undefined && !entry.shuttingDown;
    }

    // 预热已登记的托管节点池。
    public async prewarmNodePoolAsync(bundleName: string, path: string, targetCount: number): Promise<void> {
        const key = `${bundleName}|${path}`;
        const entry = this.m_managedPools.get(key);
        if (!entry || entry.shuttingDown) {
            throw new Error(`Active NodePool is not registered for "${bundleName}/${path}".`);
        }
        entry.inFlightCount++;
        try {
            const pool = await this.ensureManagedPool(entry);
            if (!entry.shuttingDown) {
                pool.prewarm(targetCount);
            }
        } finally {
            entry.inFlightCount--;
            this.tryFinalizeShuttingDownPool(entry);
        }
    }

    // 注销托管池：立即销毁空闲节点，等待活动节点归还及在途加载结束后再释放 Prefab 句柄。
    public unregisterNodePool(bundleName: string, path: string): boolean {
        const key = `${bundleName}|${path}`;
        const entry = this.m_managedPools.get(key);
        if (!entry || entry.shuttingDown) {
            return false;
        }
        entry.shuttingDown = true;
        entry.pool?.beginShutdown();
        this.tryFinalizeShuttingDownPool(entry);
        return true;
    }

    // 对全部已登记托管池发起延迟注销。
    public clearNodePools(): void {
        for (const entry of [...this.m_managedPools.values()]) {
            if (!entry.shuttingDown) {
                entry.shuttingDown = true;
                entry.pool?.beginShutdown();
                this.tryFinalizeShuttingDownPool(entry);
            }
        }
    }

    // 统一获取受管 Prefab 实例：若已登记托管池则从池借出，否则创建独立受管实例；结束时统一调用 releaseNode()。
    public async getNodeAsync(bundleName: string, path: string, parent?: Node | null): Promise<Node> {
        validateNonEmpty(bundleName, "bundleName");
        validateNonEmpty(path, "path");
        const key = `${bundleName}|${path}`;
        const poolEntry = this.m_managedPools.get(key);

        if (poolEntry) {
            if (poolEntry.shuttingDown) {
                throw new Error(`NodePool for "${bundleName}/${path}" is shutting down and cannot acquire new nodes.`);
            }
            poolEntry.inFlightCount++;
            try {
                const pool = await this.ensureManagedPool(poolEntry);
                if (poolEntry.shuttingDown) {
                    throw new Error(`NodePool for "${bundleName}/${path}" began shutting down while loading.`);
                }
                const node = pool.acquire(parent);
                this.m_managedNodes.set(node, { kind: "pooled", poolEntry });
                return node;
            } finally {
                poolEntry.inFlightCount--;
                this.tryFinalizeShuttingDownPool(poolEntry);
            }
        }

        const handle = await this.getPrefabAsync(bundleName, path);
        try {
            const node = instantiate(handle.asset);
            if (parent) {
                parent.addChild(node);
            }
            node.active = true;
            this.m_managedNodes.set(node, { kind: "standalone", handle });
            return node;
        } catch (error) {
            handle.dispose();
            throw error;
        }
    }

    // 统一归还由 getNodeAsync 获取的实例（自动区分池化实例与独立实例）；未知或重复归还返回 false。
    public releaseNode(node: Node | null | undefined): boolean {
        if (!node) {
            return false;
        }
        const ownership = this.m_managedNodes.get(node);
        if (!ownership) {
            return false;
        }
        this.m_managedNodes.delete(node);

        if (ownership.kind === "pooled") {
            try {
                return ownership.poolEntry.pool?.release(node) ?? false;
            } finally {
                this.tryFinalizeShuttingDownPool(ownership.poolEntry);
            }
        }

        try {
            if (isValid(node, true)) {
                node.removeFromParent();
                node.destroy();
            }
        } finally {
            ownership.handle.dispose();
        }
        return true;
    }

    // 预加载场景（可选指定所在 Bundle）。
    public async preloadSceneAsync(sceneName: string, bundleName?: string): Promise<void> {
        validateNonEmpty(sceneName, "sceneName");
        if (bundleName) {
            const bundle = await this.loadBundleAsync(bundleName);
            await new Promise<void>((resolve, reject) => {
                bundle.preloadScene(sceneName, (error) => {
                    if (error) {
                        CoreLog.warn(LogCategory.Resource, `[Core.Resource] preloadScene failed: ${bundleName}/${sceneName}`, error);
                        reject(error);
                        return;
                    }
                    resolve();
                });
            });
            return;
        }

        await new Promise<void>((resolve, reject) => {
            director.preloadScene(sceneName, undefined, (error) => {
                if (error) {
                    CoreLog.warn(LogCategory.Resource, `[Core.Resource] preloadScene failed: ${sceneName}`, error);
                    reject(error);
                    return;
                }
                resolve();
            });
        });
    }

    // 切换 Single 场景，限制同一时间仅允许一个场景切换请求。
    public async loadSceneAsync(sceneName: string, bundleName?: string): Promise<Scene | null> {
        validateNonEmpty(sceneName, "sceneName");
        if (this.m_sceneTransitionInProgress) {
            throw new Error(`A scene transition is already in progress. Cannot load "${sceneName}".`);
        }

        this.m_sceneTransitionInProgress = true;
        try {
            if (bundleName) {
                await this.loadBundleAsync(bundleName);
            }
            return await new Promise<Scene | null>((resolve, reject) => {
                const accepted = director.loadScene(sceneName, (error, scene) => {
                    if (error) {
                        CoreLog.error(LogCategory.Resource, `[Core.Resource] loadScene failed: ${sceneName}`, error);
                        reject(error);
                        return;
                    }
                    CoreLog.log(LogCategory.Resource, `[Core.Resource] loadScene succeeded: ${sceneName}`);
                    resolve(scene ?? director.getScene());
                });
                if (!accepted) {
                    const err = new Error(`director.loadScene() rejected scene "${sceneName}".`);
                    CoreLog.error(LogCategory.Resource, `[Core.Resource] loadScene rejected: ${sceneName}`, err);
                    reject(err);
                }
            });
        } finally {
            this.m_sceneTransitionInProgress = false;
        }
    }

    // 查询指定 Bundle 资源的当前引用计数（供诊断与测试使用）。
    public getAssetRefCount<T extends Asset>(bundleName: string, path: string, type: Constructor<T>): number {
        const typeKey = type.name || "Asset";
        return this.m_bundleAssets.get(`${bundleName}|${path}|${typeKey}`)?.refCount ?? 0;
    }

    // 查询指定远程图片的当前引用计数（供诊断与测试使用）。
    public getRemoteSpriteFrameRefCount(url: string): number {
        return this.m_remoteSprites.get(url)?.refCount ?? 0;
    }

    // 全局关闭管理器：释放所有托管节点、池、远程图片与 Bundle 资源，并使所有旧句柄失效。
    public dispose(): void {
        this.m_generation++;
        for (const node of [...this.m_managedNodes.keys()]) {
            this.releaseNode(node);
        }
        this.clearNodePools();
        for (const entry of [...this.m_managedPools.values()]) {
            entry.pool?.beginShutdown();
            entry.prefabHandle?.dispose();
            this.m_managedPools.delete(entry.key);
        }
        for (const entry of [...this.m_bundleAssets.values()]) {
            this.evictBundleEntry(entry, "ResourceManager.dispose");
        }
        for (const entry of [...this.m_remoteSprites.values()]) {
            for (const handle of entry.handles) {
                handle.invalidate();
            }
            entry.handles.clear();
            entry.spriteFrame.destroy();
            entry.texture.destroy();
            this.m_remoteSprites.delete(entry.url);
        }
        this.m_loadingBundles.clear();
        this.m_loadingBundleAssets.clear();
        this.m_loadingRemoteSprites.clear();
        this.m_sceneTransitionInProgress = false;
    }

    private async loadBundleEntryInternal<T extends Asset>(
        key: string,
        bundleName: string,
        path: string,
        type: Constructor<T>,
    ): Promise<BundleAssetEntry<T>> {
        const startGeneration = this.m_generation;
        try {
            const bundle = await this.loadBundleAsync(bundleName);
            const asset = await new Promise<T>((resolve, reject) => {
                bundle.load(path, type, (error, data) => {
                    if (error || !data) {
                        const err = error ?? new Error(`Failed to load asset "${bundleName}/${path}".`);
                        CoreLog.error(LogCategory.Resource, `[Core.Resource] load failed: ${bundleName}/${path}`, err);
                        reject(err);
                        return;
                    }
                    resolve(data);
                });
            });

            if (this.m_generation !== startGeneration) {
                bundle.release(path, type);
                throw new Error(`ResourceManager was disposed while loading "${bundleName}/${path}".`);
            }

            const entry: BundleAssetEntry<T> = {
                key,
                bundleName,
                assetPath: path,
                assetType: type,
                asset,
                refCount: 0,
                handles: new Set(),
            };
            this.m_bundleAssets.set(key, entry as unknown as BundleAssetEntry);
            CoreLog.log(LogCategory.Resource, `[Core.Resource] loaded: ${bundleName}/${path}`);
            return entry;
        } finally {
            this.m_loadingBundleAssets.delete(key);
        }
    }

    private createBundleHandle<T extends Asset>(entry: BundleAssetEntry<T>): ResourceHandle<T> {
        entry.refCount++;
        const handle = new ResourceHandle<T>(entry.key, entry.asset, () => {
            entry.handles.delete(handle);
            if (entry.refCount > 0) {
                entry.refCount--;
            }
            CoreLog.log(LogCategory.Resource, `[Core.Resource] release: ${entry.bundleName}/${entry.assetPath}, refCount=${entry.refCount}`);
            if (entry.refCount === 0 && this.m_bundleAssets.get(entry.key) === (entry as unknown as BundleAssetEntry)) {
                this.evictBundleEntry(entry as unknown as BundleAssetEntry, "refCount reached 0");
            }
        });
        entry.handles.add(handle);
        CoreLog.log(LogCategory.Resource, `[Core.Resource] retain: ${entry.bundleName}/${entry.assetPath}, refCount=${entry.refCount}`);
        return handle;
    }

    private evictBundleEntry(entry: BundleAssetEntry, reason: string): void {
        this.m_bundleAssets.delete(entry.key);
        for (const handle of entry.handles) {
            handle.invalidate();
        }
        entry.handles.clear();
        entry.refCount = 0;
        const bundle = assetManager.getBundle(entry.bundleName);
        if (bundle) {
            bundle.release(entry.assetPath, entry.assetType);
        }
        CoreLog.log(LogCategory.Resource, `[Core.Resource] evicted (${reason}): ${entry.bundleName}/${entry.assetPath}`);
    }

    private createRemoteSpriteHandle(entry: RemoteSpriteEntry): ResourceHandle<SpriteFrame> {
        entry.refCount++;
        const handle = new ResourceHandle<SpriteFrame>(entry.url, entry.spriteFrame, () => {
            entry.handles.delete(handle);
            if (entry.refCount > 0) {
                entry.refCount--;
            }
            CoreLog.log(LogCategory.Resource, `[Core.Resource] releaseRemote: ${entry.url}, refCount=${entry.refCount}`);
            if (entry.refCount === 0 && this.m_remoteSprites.get(entry.url) === entry) {
                this.m_remoteSprites.delete(entry.url);
                entry.spriteFrame.destroy();
                entry.texture.destroy();
                CoreLog.log(LogCategory.Resource, `[Core.Resource] destroyed remote sprite: ${entry.url}`);
            }
        });
        entry.handles.add(handle);
        return handle;
    }

    private async ensureManagedPool(entry: ManagedPoolEntry): Promise<NodePool> {
        if (entry.pool) {
            return entry.pool;
        }
        if (!entry.loadPromise) {
            entry.loadPromise = this.getPrefabAsync(entry.bundleName, entry.path).then(
                (handle) => {
                    entry.prefabHandle = handle;
                    const pool = new NodePool(handle.asset, entry.options);
                    entry.pool = pool;
                    if (entry.shuttingDown) {
                        pool.beginShutdown();
                    }
                    entry.loadPromise = null;
                    return pool;
                },
                (error) => {
                    entry.loadPromise = null;
                    throw error;
                },
            );
        }
        return entry.loadPromise;
    }

    private tryFinalizeShuttingDownPool(entry: ManagedPoolEntry): void {
        if (!entry.shuttingDown || entry.inFlightCount > 0 || entry.loadPromise !== null) {
            return;
        }
        if (entry.pool && entry.pool.activeCount > 0) {
            return;
        }
        entry.prefabHandle?.dispose();
        entry.prefabHandle = null;
        entry.pool = null;
        this.m_managedPools.delete(entry.key);
        CoreLog.log(LogCategory.Pool, `[Core.Resource] finalized NodePool shutdown: ${entry.bundleName}/${entry.path}.`);
    }
}

// 仅供内部单元测试重置 ResourceManager 单例，不从包根导出。
export function resetResourceManagerForTests(): void {
    const existing = ResourceManager.getExistingInstance();
    existing?.dispose();
    ResourceManager.clearInstance();
}
