// 为 Node 单元测试提供可控的 Cocos Creator cc 模块替身。
export const _decorator = {
    ccclass() {
        return (ctor) => ctor;
    },
    property(optionsOrTarget, propertyKey) {
        if (propertyKey === undefined) return () => {};
    },
};

let mockSafeAreaRect = { x: 0, y: 0, width: 750, height: 1334 };
let mockVisibleSize = { width: 750, height: 1334 };

export function setMockViewportForTests(visibleSize, safeAreaRect) {
    if (visibleSize) {
        mockVisibleSize = { ...visibleSize };
    }
    if (safeAreaRect) {
        mockSafeAreaRect = { ...safeAreaRect };
    }
}

export const sys = {
    platform: "DESKTOP_BROWSER",
    os: "Windows",
    getSafeAreaRect() {
        return { ...mockSafeAreaRect };
    },
};

export const game = {
    frameRate: 60,
    totalFrames: 1,
};

export const view = {
    getVisibleSize() {
        return { ...mockVisibleSize };
    },
};

export class CCObject {
    constructor(name = "") {
        this.name = name;
        this._destroyed = false;
    }

    get isValid() {
        return !this._destroyed;
    }

    destroy() {
        if (this._destroyed) {
            return false;
        }
        this._destroyed = true;
        return true;
    }
}

export class Component extends CCObject {
    constructor() {
        super("");
        this.node = null;
        this.enabled = true;
    }

    get enabledInHierarchy() {
        return this.enabled && this.isValid && Boolean(this.node?.isValid && this.node?.active);
    }

    addComponent(ctor) {
        return this.node.addComponent(ctor);
    }

    getComponent(ctor) {
        return this.node.getComponent(ctor);
    }

    getComponents(ctor) {
        return this.node.getComponents(ctor);
    }
}

export class AudioSource extends Component {
    constructor() {
        super();
        this.clip = null;
        this.loop = false;
        this.playOnAwake = true;
        this.volume = 1;
        this.playing = false;
        this.playCalls = 0;
        this.pauseCalls = 0;
        this.stopCalls = 0;
        this.oneShotCalls = [];
    }

    play() {
        this.playing = true;
        this.playCalls += 1;
    }

    pause() {
        this.playing = false;
        this.pauseCalls += 1;
    }

    stop() {
        this.playing = false;
        this.stopCalls += 1;
    }

    playOneShot(clip, volumeScale = 1) {
        this.oneShotCalls.push({ clip, volumeScale });
    }
}

export class Widget extends Component {
    constructor() {
        super();
        this.target = null;
        this.isAlignTop = false;
        this.isAlignBottom = false;
        this.isAlignLeft = false;
        this.isAlignRight = false;
        this.isAbsoluteTop = true;
        this.isAbsoluteBottom = true;
        this.isAbsoluteLeft = true;
        this.isAbsoluteRight = true;
        this.top = 0;
        this.bottom = 0;
        this.left = 0;
        this.right = 0;
        this.updateAlignmentCalls = 0;
    }

    updateAlignment() {
        this.updateAlignmentCalls += 1;
    }
}

export class UITransform extends Component {
    constructor() {
        super();
        this.width = 0;
        this.height = 0;
    }
}

export class Asset extends CCObject {
    constructor(name = "") {
        super(name);
    }
}

export class Node extends CCObject {
    constructor(name = "Node") {
        super(name);
        this.active = true;
        this.parent = null;
        this.children = [];
        this._components = [];
        this.destroyCalls = 0;
    }

    get components() {
        return this._components;
    }

    addComponent(ctor) {
        const comp = new ctor();
        comp.node = this;
        this._components.push(comp);
        return comp;
    }

    getComponent(ctor) {
        return this._components.find((comp) => comp instanceof ctor) ?? null;
    }

    getComponents(ctor) {
        return this._components.filter((comp) => comp instanceof ctor);
    }

    addChild(child) {
        if (child.parent && child.parent !== this) {
            child.removeFromParent();
        }
        if (!this.children.includes(child)) {
            this.children.push(child);
        }
        child.parent = this;
    }

    removeFromParent() {
        if (!this.parent) {
            return;
        }
        const idx = this.parent.children.indexOf(this);
        if (idx >= 0) {
            this.parent.children.splice(idx, 1);
        }
        this.parent = null;
    }

    setSiblingIndex(index) {
        if (!this.parent) {
            return;
        }
        const siblings = this.parent.children;
        const current = siblings.indexOf(this);
        if (current < 0) {
            return;
        }
        siblings.splice(current, 1);
        const clamped = Math.max(0, Math.min(index, siblings.length));
        siblings.splice(clamped, 0, this);
    }

    destroy() {
        this.destroyCalls += 1;
        this.removeFromParent();
        for (const comp of this._components) {
            comp.destroy();
        }
        return super.destroy();
    }
}

export class Scene extends Node {
    constructor(name = "Scene") {
        super(name);
    }
}

export class Prefab extends Asset {
    constructor(name = "Prefab") {
        super(name);
    }
}

export class ImageAsset extends Asset {
    constructor(name = "ImageAsset") {
        super(name);
    }
}

export class Texture2D extends Asset {
    constructor(name = "Texture2D") {
        super(name);
        this.image = null;
    }
}

export class SpriteFrame extends Asset {
    constructor(name = "SpriteFrame") {
        super(name);
        this.texture = null;
    }
}

export class SpriteAtlas extends Asset {
    constructor(name = "SpriteAtlas", frames = {}) {
        super(name);
        this.spriteFrames = frames;
        this._spriteFrames = frames;
    }

    getSpriteFrame(key) {
        if (!this.spriteFrames) {
            return null;
        }
        return this.spriteFrames[key] ?? null;
    }
}

export class AnimationClip extends Asset {}
export class AudioClip extends Asset {}
export class Material extends Asset {}

let instantiateHook = null;

export function instantiate(original) {
    if (instantiateHook) {
        return instantiateHook(original);
    }
    const node = new Node(`${original?.name || "Node"}_instance`);
    node.sourcePrefab = original;
    return node;
}

export function setInstantiateHookForTests(fn) {
    instantiateHook = fn;
}

export function isValid(value, _strictMode) {
    return value != null && value.isValid !== false;
}

// 模拟 AssetManager 与 Bundle 注册表。
const loadedBundles = new Map();
const registeredBundleSpecs = new Map();
let loadBundleCallCount = new Map();
let mockRemoteHandler = null;

export function createMockBundle(name, options = {}) {
    const assets = options.assets ?? new Map();
    const released = [];
    const preloadedAssets = [];
    const preloadedScenes = [];
    let loadCalls = 0;

    return {
        name,
        released,
        preloadedAssets,
        preloadedScenes,
        get loadCalls() {
            return loadCalls;
        },
        load(paths, type, onComplete) {
            loadCalls += 1;
            const finish = () => {
                if (options.onLoad) {
                    options.onLoad(paths, type, onComplete);
                    return;
                }
                const key = `${paths}|${type?.name || "Asset"}`;
                const value = assets.has(key) ? assets.get(key) : assets.get(paths);
                if (value instanceof Error) {
                    onComplete(value, null);
                    return;
                }
                if (!value) {
                    onComplete(new Error(`Mock asset not found: ${name}/${paths}`), null);
                    return;
                }
                const resolved = typeof value === "function" ? value() : value;
                onComplete(null, resolved);
            };
            if (options.asyncDelayMs != null) {
                setTimeout(finish, options.asyncDelayMs);
            } else {
                queueMicrotask(finish);
            }
        },
        preload(paths, type, onComplete) {
            preloadedAssets.push({ paths, type });
            queueMicrotask(() => {
                if (options.preloadError) {
                    onComplete?.(options.preloadError);
                } else {
                    onComplete?.(null, []);
                }
            });
        },
        preloadScene(sceneName, onComplete) {
            preloadedScenes.push(sceneName);
            queueMicrotask(() => {
                if (options.preloadSceneError) {
                    onComplete?.(options.preloadSceneError);
                } else {
                    onComplete?.(null);
                }
            });
        },
        release(path, type) {
            released.push({ path, type });
        },
    };
}

export function registerMockBundle(name, bundleOrOptions) {
    const bundle = typeof bundleOrOptions?.load === "function"
        ? bundleOrOptions
        : createMockBundle(name, bundleOrOptions);
    registeredBundleSpecs.set(name, bundle);
    return bundle;
}

export function getLoadBundleCallCount(name) {
    return loadBundleCallCount.get(name) ?? 0;
}

export function setMockRemoteHandler(handler) {
    mockRemoteHandler = handler;
}

export const assetManager = {
    getBundle(name) {
        return loadedBundles.get(name) ?? null;
    },
    loadBundle(nameOrUrl, onComplete) {
        loadBundleCallCount.set(nameOrUrl, (loadBundleCallCount.get(nameOrUrl) ?? 0) + 1);
        const existing = loadedBundles.get(nameOrUrl);
        if (existing) {
            queueMicrotask(() => onComplete(null, existing));
            return;
        }
        const registered = registeredBundleSpecs.get(nameOrUrl);
        queueMicrotask(() => {
            if (!registered) {
                onComplete(new Error(`Mock bundle not found: ${nameOrUrl}`), null);
                return;
            }
            if (registered instanceof Error) {
                onComplete(registered, null);
                return;
            }
            loadedBundles.set(nameOrUrl, registered);
            onComplete(null, registered);
        });
    },
    loadRemote(url, optionsOrComplete, maybeComplete) {
        const onComplete = typeof optionsOrComplete === "function" ? optionsOrComplete : maybeComplete;
        queueMicrotask(() => {
            if (mockRemoteHandler) {
                mockRemoteHandler(url, onComplete);
                return;
            }
            onComplete(null, new ImageAsset(url));
        });
    },
};

// 模拟 director 场景切换与预加载。
let currentScene = new Scene("InitialScene");
let directorLoadSceneHandler = null;
let directorPreloadSceneHandler = null;
const persistRootNodes = new Set();

export function setMockDirectorHandlers(handlers = {}) {
    directorLoadSceneHandler = handlers.loadScene ?? null;
    directorPreloadSceneHandler = handlers.preloadScene ?? null;
}

export const director = {
    getScene() {
        return currentScene;
    },
    loadScene(sceneName, onLaunched) {
        if (directorLoadSceneHandler) {
            return directorLoadSceneHandler(sceneName, onLaunched, (nextScene) => {
                currentScene = nextScene;
            });
        }
        queueMicrotask(() => {
            currentScene = new Scene(sceneName);
            onLaunched?.(null, currentScene);
        });
        return true;
    },
    preloadScene(sceneName, onProgress, onLoaded) {
        const callback = typeof onProgress === "function" && !onLoaded ? onProgress : onLoaded;
        if (directorPreloadSceneHandler) {
            directorPreloadSceneHandler(sceneName, callback);
            return;
        }
        queueMicrotask(() => {
            callback?.(null);
        });
    },
    addPersistRootNode(node) {
        persistRootNodes.add(node);
    },
    removePersistRootNode(node) {
        persistRootNodes.delete(node);
    },
};

// 重置模拟的 Creator 运行时状态。
export function resetCcMock() {
    sys.platform = "DESKTOP_BROWSER";
    sys.os = "Windows";
    game.frameRate = 60;
    game.totalFrames = 1;
    mockVisibleSize = { width: 750, height: 1334 };
    mockSafeAreaRect = { x: 0, y: 0, width: 750, height: 1334 };
    instantiateHook = null;
    loadedBundles.clear();
    registeredBundleSpecs.clear();
    loadBundleCallCount = new Map();
    mockRemoteHandler = null;
    currentScene = new Scene("InitialScene");
    directorLoadSceneHandler = null;
    directorPreloadSceneHandler = null;
    persistRootNodes.clear();
}
