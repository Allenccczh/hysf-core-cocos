var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AnimationClip, assetManager, AudioClip, director, instantiate, isValid, Material, Prefab, SpriteAtlas, SpriteFrame, Texture2D, } from "cc";
import { Singleton } from "../common/Singletons/Singleton.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { NodePool } from "../pool/NodePool.js";
import { ResourceHandle } from "./ResourceHandle.js";
// 校验字符串参数非空且非纯空白。
function validateNonEmpty(value, label) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error(`${label} must not be empty or whitespace.`);
    }
    return value;
}
// 为 SpriteFrame 补齐 Cocos 子资源路径后缀。
function normalizeSubAssetPath(path, suffix) {
    return path.endsWith(suffix) ? path : `${path}${suffix}`;
}
// 检查 SpriteAtlas 及其内部精灵帧映射是否仍有效。
function isSpriteAtlasValid(atlas) {
    if (!atlas || !isValid(atlas, true)) {
        return false;
    }
    const raw = atlas;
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
    constructor() {
        super();
        this.m_loadingBundles = new Map();
        this.m_bundleAssets = new Map();
        this.m_loadingBundleAssets = new Map();
        this.m_remoteSprites = new Map();
        this.m_loadingRemoteSprites = new Map();
        this.m_managedPools = new Map();
        this.m_managedNodes = new Map();
        this.m_sceneTransitionInProgress = false;
        this.m_generation = 0;
    }
    // 加载或复用已加载的 AssetManager.Bundle，并发请求自动合并。
    loadBundleAsync(bundleName) {
        validateNonEmpty(bundleName, "bundleName");
        const existing = assetManager.getBundle(bundleName);
        if (existing) {
            return Promise.resolve(existing);
        }
        const inFlight = this.m_loadingBundles.get(bundleName);
        if (inFlight) {
            return inFlight;
        }
        const promise = new Promise((resolve, reject) => {
            assetManager.loadBundle(bundleName, (error, bundle) => {
                this.m_loadingBundles.delete(bundleName);
                if (error || !bundle) {
                    const err = error !== null && error !== void 0 ? error : new Error(`Failed to load bundle "${bundleName}".`);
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
    preloadAssetAsync(bundleName, path, type) {
        return __awaiter(this, void 0, void 0, function* () {
            validateNonEmpty(bundleName, "bundleName");
            validateNonEmpty(path, "path");
            const bundle = yield this.loadBundleAsync(bundleName);
            yield new Promise((resolve, reject) => {
                bundle.preload(path, type, (error) => {
                    if (error) {
                        CoreLog.warn(LogCategory.Resource, `[Core.Resource] preloadAsset failed: ${bundleName}/${path}`, error);
                        reject(error);
                        return;
                    }
                    resolve();
                });
            });
        });
    }
    // 泛型加载指定 Bundle 与类型的资源，并返回调用方独占的幂等 ResourceHandle<T>。
    getAssetAsync(bundleName, path, type) {
        return __awaiter(this, void 0, void 0, function* () {
            validateNonEmpty(bundleName, "bundleName");
            validateNonEmpty(path, "path");
            const typeKey = type.name || "Asset";
            const key = `${bundleName}|${path}|${typeKey}`;
            const cached = this.m_bundleAssets.get(key);
            if (cached) {
                if (type === SpriteAtlas && !isSpriteAtlasValid(cached.asset)) {
                    this.evictBundleEntry(cached, "invalid SpriteAtlas cache");
                }
                else {
                    return this.createBundleHandle(cached);
                }
            }
            let loading = this.m_loadingBundleAssets.get(key);
            if (!loading) {
                loading = this.loadBundleEntryInternal(key, bundleName, path, type);
                this.m_loadingBundleAssets.set(key, loading);
            }
            const entry = yield loading;
            if (type === SpriteAtlas && !isSpriteAtlasValid(entry.asset)) {
                this.evictBundleEntry(entry, "invalid SpriteAtlas after load");
                throw new Error(`Loaded SpriteAtlas is invalid: ${bundleName}/${path}`);
            }
            return this.createBundleHandle(entry);
        });
    }
    getPrefabAsync(bundleName, path) {
        return this.getAssetAsync(bundleName, path, Prefab);
    }
    getSpriteFrameAsync(bundleName, path) {
        validateNonEmpty(path, "path");
        return this.getAssetAsync(bundleName, normalizeSubAssetPath(path, "/spriteFrame"), SpriteFrame);
    }
    getTextureAsync(bundleName, path) {
        validateNonEmpty(path, "path");
        return this.getAssetAsync(bundleName, normalizeSubAssetPath(path, "/texture"), Texture2D);
    }
    getAtlasAsync(bundleName, path) {
        return this.getAssetAsync(bundleName, path, SpriteAtlas);
    }
    getAudioClipAsync(bundleName, path) {
        return this.getAssetAsync(bundleName, path, AudioClip);
    }
    getAnimationClipAsync(bundleName, path) {
        return this.getAssetAsync(bundleName, path, AnimationClip);
    }
    getMaterialAsync(bundleName, path) {
        return this.getAssetAsync(bundleName, path, Material);
    }
    // 下载并缓存远程图片为 SpriteFrame，返回可幂等释放的句柄；最后一份释放时销毁纹理。
    getRemoteSpriteFrameAsync(url) {
        return __awaiter(this, void 0, void 0, function* () {
            validateNonEmpty(url, "url");
            const cached = this.m_remoteSprites.get(url);
            if (cached) {
                return this.createRemoteSpriteHandle(cached);
            }
            let loading = this.m_loadingRemoteSprites.get(url);
            if (!loading) {
                const startGeneration = this.m_generation;
                loading = new Promise((resolve, reject) => {
                    assetManager.loadRemote(url, { cacheEnabled: true }, (error, imageAsset) => {
                        this.m_loadingRemoteSprites.delete(url);
                        if (error || !imageAsset) {
                            const err = error !== null && error !== void 0 ? error : new Error(`Failed to load remote image: ${url}`);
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
                        const entry = {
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
            const entry = yield loading;
            return this.createRemoteSpriteHandle(entry);
        });
    }
    // 从已加载的 SpriteAtlas 中安全取得指定名称的精灵帧。
    static getSpriteFrameFromAtlas(atlas, spriteName) {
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
    registerNodePool(bundleName, path, options) {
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
    hasNodePool(bundleName, path) {
        const entry = this.m_managedPools.get(`${bundleName}|${path}`);
        return entry !== undefined && !entry.shuttingDown;
    }
    // 预热已登记的托管节点池。
    prewarmNodePoolAsync(bundleName, path, targetCount) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = `${bundleName}|${path}`;
            const entry = this.m_managedPools.get(key);
            if (!entry || entry.shuttingDown) {
                throw new Error(`Active NodePool is not registered for "${bundleName}/${path}".`);
            }
            entry.inFlightCount++;
            try {
                const pool = yield this.ensureManagedPool(entry);
                if (!entry.shuttingDown) {
                    pool.prewarm(targetCount);
                }
            }
            finally {
                entry.inFlightCount--;
                this.tryFinalizeShuttingDownPool(entry);
            }
        });
    }
    // 注销托管池：立即销毁空闲节点，等待活动节点归还及在途加载结束后再释放 Prefab 句柄。
    unregisterNodePool(bundleName, path) {
        var _a;
        const key = `${bundleName}|${path}`;
        const entry = this.m_managedPools.get(key);
        if (!entry || entry.shuttingDown) {
            return false;
        }
        entry.shuttingDown = true;
        (_a = entry.pool) === null || _a === void 0 ? void 0 : _a.beginShutdown();
        this.tryFinalizeShuttingDownPool(entry);
        return true;
    }
    // 对全部已登记托管池发起延迟注销。
    clearNodePools() {
        var _a;
        for (const entry of [...this.m_managedPools.values()]) {
            if (!entry.shuttingDown) {
                entry.shuttingDown = true;
                (_a = entry.pool) === null || _a === void 0 ? void 0 : _a.beginShutdown();
                this.tryFinalizeShuttingDownPool(entry);
            }
        }
    }
    // 统一获取受管 Prefab 实例：若已登记托管池则从池借出，否则创建独立受管实例；结束时统一调用 releaseNode()。
    getNodeAsync(bundleName, path, parent) {
        return __awaiter(this, void 0, void 0, function* () {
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
                    const pool = yield this.ensureManagedPool(poolEntry);
                    if (poolEntry.shuttingDown) {
                        throw new Error(`NodePool for "${bundleName}/${path}" began shutting down while loading.`);
                    }
                    const node = pool.acquire(parent);
                    this.m_managedNodes.set(node, { kind: "pooled", poolEntry });
                    return node;
                }
                finally {
                    poolEntry.inFlightCount--;
                    this.tryFinalizeShuttingDownPool(poolEntry);
                }
            }
            const handle = yield this.getPrefabAsync(bundleName, path);
            try {
                const node = instantiate(handle.asset);
                if (parent) {
                    parent.addChild(node);
                }
                node.active = true;
                this.m_managedNodes.set(node, { kind: "standalone", handle });
                return node;
            }
            catch (error) {
                handle.dispose();
                throw error;
            }
        });
    }
    // 统一归还由 getNodeAsync 获取的实例（自动区分池化实例与独立实例）；未知或重复归还返回 false。
    releaseNode(node) {
        var _a, _b;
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
                return (_b = (_a = ownership.poolEntry.pool) === null || _a === void 0 ? void 0 : _a.release(node)) !== null && _b !== void 0 ? _b : false;
            }
            finally {
                this.tryFinalizeShuttingDownPool(ownership.poolEntry);
            }
        }
        try {
            if (isValid(node, true)) {
                node.removeFromParent();
                node.destroy();
            }
        }
        finally {
            ownership.handle.dispose();
        }
        return true;
    }
    // 预加载场景（可选指定所在 Bundle）。
    preloadSceneAsync(sceneName, bundleName) {
        return __awaiter(this, void 0, void 0, function* () {
            validateNonEmpty(sceneName, "sceneName");
            if (bundleName) {
                const bundle = yield this.loadBundleAsync(bundleName);
                yield new Promise((resolve, reject) => {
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
            yield new Promise((resolve, reject) => {
                director.preloadScene(sceneName, undefined, (error) => {
                    if (error) {
                        CoreLog.warn(LogCategory.Resource, `[Core.Resource] preloadScene failed: ${sceneName}`, error);
                        reject(error);
                        return;
                    }
                    resolve();
                });
            });
        });
    }
    // 切换 Single 场景，限制同一时间仅允许一个场景切换请求。
    loadSceneAsync(sceneName, bundleName) {
        return __awaiter(this, void 0, void 0, function* () {
            validateNonEmpty(sceneName, "sceneName");
            if (this.m_sceneTransitionInProgress) {
                throw new Error(`A scene transition is already in progress. Cannot load "${sceneName}".`);
            }
            this.m_sceneTransitionInProgress = true;
            try {
                if (bundleName) {
                    yield this.loadBundleAsync(bundleName);
                }
                return yield new Promise((resolve, reject) => {
                    const accepted = director.loadScene(sceneName, (error, scene) => {
                        if (error) {
                            CoreLog.error(LogCategory.Resource, `[Core.Resource] loadScene failed: ${sceneName}`, error);
                            reject(error);
                            return;
                        }
                        CoreLog.log(LogCategory.Resource, `[Core.Resource] loadScene succeeded: ${sceneName}`);
                        resolve(scene !== null && scene !== void 0 ? scene : director.getScene());
                    });
                    if (!accepted) {
                        const err = new Error(`director.loadScene() rejected scene "${sceneName}".`);
                        CoreLog.error(LogCategory.Resource, `[Core.Resource] loadScene rejected: ${sceneName}`, err);
                        reject(err);
                    }
                });
            }
            finally {
                this.m_sceneTransitionInProgress = false;
            }
        });
    }
    // 查询指定 Bundle 资源的当前引用计数（供诊断与测试使用）。
    getAssetRefCount(bundleName, path, type) {
        var _a, _b;
        const typeKey = type.name || "Asset";
        return (_b = (_a = this.m_bundleAssets.get(`${bundleName}|${path}|${typeKey}`)) === null || _a === void 0 ? void 0 : _a.refCount) !== null && _b !== void 0 ? _b : 0;
    }
    // 查询指定远程图片的当前引用计数（供诊断与测试使用）。
    getRemoteSpriteFrameRefCount(url) {
        var _a, _b;
        return (_b = (_a = this.m_remoteSprites.get(url)) === null || _a === void 0 ? void 0 : _a.refCount) !== null && _b !== void 0 ? _b : 0;
    }
    // 全局关闭管理器：释放所有托管节点、池、远程图片与 Bundle 资源，并使所有旧句柄失效。
    dispose() {
        var _a, _b;
        this.m_generation++;
        for (const node of [...this.m_managedNodes.keys()]) {
            this.releaseNode(node);
        }
        this.clearNodePools();
        for (const entry of [...this.m_managedPools.values()]) {
            (_a = entry.pool) === null || _a === void 0 ? void 0 : _a.beginShutdown();
            (_b = entry.prefabHandle) === null || _b === void 0 ? void 0 : _b.dispose();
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
    loadBundleEntryInternal(key, bundleName, path, type) {
        return __awaiter(this, void 0, void 0, function* () {
            const startGeneration = this.m_generation;
            try {
                const bundle = yield this.loadBundleAsync(bundleName);
                const asset = yield new Promise((resolve, reject) => {
                    bundle.load(path, type, (error, data) => {
                        if (error || !data) {
                            const err = error !== null && error !== void 0 ? error : new Error(`Failed to load asset "${bundleName}/${path}".`);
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
                const entry = {
                    key,
                    bundleName,
                    assetPath: path,
                    assetType: type,
                    asset,
                    refCount: 0,
                    handles: new Set(),
                };
                this.m_bundleAssets.set(key, entry);
                CoreLog.log(LogCategory.Resource, `[Core.Resource] loaded: ${bundleName}/${path}`);
                return entry;
            }
            finally {
                this.m_loadingBundleAssets.delete(key);
            }
        });
    }
    createBundleHandle(entry) {
        entry.refCount++;
        const handle = new ResourceHandle(entry.key, entry.asset, () => {
            entry.handles.delete(handle);
            if (entry.refCount > 0) {
                entry.refCount--;
            }
            CoreLog.log(LogCategory.Resource, `[Core.Resource] release: ${entry.bundleName}/${entry.assetPath}, refCount=${entry.refCount}`);
            if (entry.refCount === 0 && this.m_bundleAssets.get(entry.key) === entry) {
                this.evictBundleEntry(entry, "refCount reached 0");
            }
        });
        entry.handles.add(handle);
        CoreLog.log(LogCategory.Resource, `[Core.Resource] retain: ${entry.bundleName}/${entry.assetPath}, refCount=${entry.refCount}`);
        return handle;
    }
    evictBundleEntry(entry, reason) {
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
    createRemoteSpriteHandle(entry) {
        entry.refCount++;
        const handle = new ResourceHandle(entry.url, entry.spriteFrame, () => {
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
    ensureManagedPool(entry) {
        return __awaiter(this, void 0, void 0, function* () {
            if (entry.pool) {
                return entry.pool;
            }
            if (!entry.loadPromise) {
                entry.loadPromise = this.getPrefabAsync(entry.bundleName, entry.path).then((handle) => {
                    entry.prefabHandle = handle;
                    const pool = new NodePool(handle.asset, entry.options);
                    entry.pool = pool;
                    if (entry.shuttingDown) {
                        pool.beginShutdown();
                    }
                    entry.loadPromise = null;
                    return pool;
                }, (error) => {
                    entry.loadPromise = null;
                    throw error;
                });
            }
            return entry.loadPromise;
        });
    }
    tryFinalizeShuttingDownPool(entry) {
        var _a;
        if (!entry.shuttingDown || entry.inFlightCount > 0 || entry.loadPromise !== null) {
            return;
        }
        if (entry.pool && entry.pool.activeCount > 0) {
            return;
        }
        (_a = entry.prefabHandle) === null || _a === void 0 ? void 0 : _a.dispose();
        entry.prefabHandle = null;
        entry.pool = null;
        this.m_managedPools.delete(entry.key);
        CoreLog.log(LogCategory.Pool, `[Core.Resource] finalized NodePool shutdown: ${entry.bundleName}/${entry.path}.`);
    }
}
// 仅供内部单元测试重置 ResourceManager 单例，不从包根导出。
export function resetResourceManagerForTests() {
    const existing = ResourceManager.getExistingInstance();
    existing === null || existing === void 0 ? void 0 : existing.dispose();
    ResourceManager.clearInstance();
}
