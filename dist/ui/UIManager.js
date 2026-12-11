var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var UIManager_1;
import { _decorator, Component, isValid } from "cc";
import { EventBus } from "../common/Events/EventBus.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { ResourceManager } from "../resource/ResourceManager.js";
import { UIBase } from "./UIBase.js";
const { ccclass } = _decorator;
function validateNonEmpty(value, label) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error(`${label} must not be empty or whitespace.`);
    }
    return value;
}
// 场景内统一的界面管理器：支持 ResourceManager Prefab 与场景预置 UI 双路线、FIFO 队列、缓存与打开栈。
let UIManager = UIManager_1 = class UIManager extends Component {
    constructor() {
        super(...arguments);
        this.m_events = new EventBus();
        this.m_records = new Map();
        this.m_stack = [];
        this.m_loadingQueue = [];
        this.m_loadingMap = new Map();
        this.m_closingSet = new Set();
        this.m_isProcessingQueue = false;
        this.m_generation = 0;
    }
    // 获取当前场景已注册的 UIManager；未就绪时抛出异常。
    static getInstance() {
        if (!this.m_instance || !isValid(this.m_instance, true)) {
            throw new Error("No active UIManager instance is registered in the current scene.");
        }
        return this.m_instance;
    }
    // 安全获取当前场景 UIManager；未就绪时返回 null。
    static tryGetInstance() {
        return this.m_instance && isValid(this.m_instance, true) ? this.m_instance : null;
    }
    // 生成资源界面的默认唯一索引键。
    static makeKey(bundle, path) {
        validateNonEmpty(bundle, "bundle");
        validateNonEmpty(path, "path");
        return `${bundle}:${path}`;
    }
    // 当前 UIManager 独占的同步事件总线（onDestroy 时释放）。
    get events() {
        return this.m_events;
    }
    // 返回当前打开栈顶的 UIBase 实例；空栈返回 null。
    get topUI() {
        this.pruneInvalidEntries();
        return this.m_stack.length > 0 ? this.m_stack[this.m_stack.length - 1].ui : null;
    }
    onLoad() {
        if (UIManager_1.m_instance && UIManager_1.m_instance !== this && isValid(UIManager_1.m_instance, true)) {
            throw new Error("Another active UIManager instance is already registered.");
        }
        UIManager_1.m_instance = this;
        CoreLog.log(LogCategory.UI, "[Core.UI] UIManager registered.");
    }
    onDestroy() {
        this.clearAll(true);
        this.m_events.dispose();
        if (UIManager_1.m_instance === this) {
            UIManager_1.m_instance = null;
        }
        CoreLog.log(LogCategory.UI, "[Core.UI] UIManager destroyed.");
    }
    // 通过 ResourceManager 异步打开或复用 Prefab 界面；同 key 正在加载或关闭时返回 null。
    openAsync(options) {
        validateNonEmpty(options.bundle, "bundle");
        validateNonEmpty(options.path, "path");
        const key = options.key !== undefined ? validateNonEmpty(options.key, "key") : UIManager_1.makeKey(options.bundle, options.path);
        this.pruneInvalidEntries();
        if (this.m_loadingMap.has(key) || this.m_closingSet.has(key)) {
            CoreLog.log(LogCategory.UI, `[Core.UI] openAsync rejected due to active transition: ${key}`);
            return Promise.resolve(null);
        }
        const existing = this.m_records.get(key);
        if (existing) {
            if (options.component && !(existing.ui instanceof options.component)) {
                return Promise.reject(new Error(`UI "${key}" is not an instance of requested component "${options.component.name}".`));
            }
            if (existing.source === "resource" && options.cache !== undefined) {
                existing.cache = options.cache;
            }
            try {
                this.activateAndCommitOpen(existing, options.params);
                return Promise.resolve(existing.ui);
            }
            catch (error) {
                return Promise.reject(error);
            }
        }
        return new Promise((resolve, reject) => {
            var _a;
            let resolveDone;
            const donePromise = new Promise((res) => {
                resolveDone = res;
            });
            const request = {
                key,
                bundle: options.bundle,
                path: options.path,
                params: options.params,
                cache: (_a = options.cache) !== null && _a !== void 0 ? _a : true,
                component: options.component,
                generation: this.m_generation,
                started: false,
                canceled: false,
                resolveOpen: (ui) => resolve(ui),
                rejectOpen: reject,
                donePromise,
                resolveDone,
            };
            this.m_loadingMap.set(key, request);
            this.m_loadingQueue.push(request);
            void this.processLoadingQueue();
        });
    }
    // 同步接管或重新打开场景中预置的 UIBase 实例；冲突时返回 null。
    openSceneUI(key, ui, params) {
        validateNonEmpty(key, "key");
        this.pruneInvalidEntries();
        if (!ui || !isValid(ui, true) || !isValid(ui.node, true)) {
            throw new Error(`Scene UI "${key}" must be a valid UIBase component.`);
        }
        if (ui.node === this.node) {
            throw new Error(`Scene UI "${key}" cannot be attached to the UIManager node itself.`);
        }
        const rootComponents = ui.node.getComponents(UIBase);
        if (rootComponents.length !== 1 || rootComponents[0] !== ui) {
            throw new Error(`Scene UI "${key}" root node must have exactly one UIBase component.`);
        }
        if (this.m_loadingMap.has(key) || this.m_closingSet.has(key)) {
            CoreLog.log(LogCategory.UI, `[Core.UI] openSceneUI rejected due to active transition: ${key}`);
            return null;
        }
        const existingByKey = this.m_records.get(key);
        if (existingByKey && existingByKey.ui !== ui) {
            CoreLog.log(LogCategory.UI, `[Core.UI] openSceneUI rejected: key "${key}" is bound to another UI.`);
            return null;
        }
        const existingKeyForUi = this.findKeyByUI(ui);
        if (existingKeyForUi && existingKeyForUi !== key) {
            CoreLog.log(LogCategory.UI, `[Core.UI] openSceneUI rejected: UI instance is already managed under "${existingKeyForUi}".`);
            return null;
        }
        let record = existingByKey;
        if (!record) {
            record = {
                key,
                source: "scene",
                ui,
                node: ui.node,
                cache: true,
                isOpen: false,
            };
            this.m_records.set(key, record);
        }
        try {
            this.activateAndCommitOpen(record, params);
        }
        catch (error) {
            if (!existingByKey) {
                this.m_records.delete(key);
                this.removeFromStack(record);
            }
            throw error;
        }
        return ui;
    }
    // 关闭指定 key 的活动界面，或取消并等待正在加载的同 key 请求完成清理。
    closeAsync(key_1) {
        return __awaiter(this, arguments, void 0, function* (key, destroy = false) {
            validateNonEmpty(key, "key");
            this.pruneInvalidEntries();
            const pending = this.m_loadingMap.get(key);
            if (pending) {
                pending.canceled = true;
                if (!pending.started) {
                    const idx = this.m_loadingQueue.indexOf(pending);
                    if (idx >= 0) {
                        this.m_loadingQueue.splice(idx, 1);
                    }
                    this.m_loadingMap.delete(key);
                    pending.resolveOpen(null);
                    pending.resolveDone();
                    CoreLog.log(LogCategory.UI, `[Core.UI] canceled queued open: ${key}`);
                    return true;
                }
                yield pending.donePromise;
                CoreLog.log(LogCategory.UI, `[Core.UI] canceled in-flight open: ${key}`);
                return true;
            }
            if (this.m_closingSet.has(key)) {
                return false;
            }
            const record = this.m_records.get(key);
            if (!record || !record.isOpen) {
                return false;
            }
            this.m_closingSet.add(key);
            const startGeneration = this.m_generation;
            try {
                yield record.ui.onClosingAsync();
            }
            catch (error) {
                this.m_closingSet.delete(key);
                throw error;
            }
            this.m_closingSet.delete(key);
            if (this.m_generation !== startGeneration) {
                return false;
            }
            // 若在退场动画期间记录已被移除或节点被外部销毁，直接收尾清理。
            if (this.m_records.get(key) !== record) {
                return false;
            }
            record.isOpen = false;
            this.removeFromStack(record);
            const evicted = destroy || !record.cache;
            if (evicted) {
                this.m_records.delete(key);
            }
            if (isValid(record.node, true)) {
                record.node.active = false;
            }
            try {
                record.ui.onClosed();
            }
            catch (error) {
                CoreLog.error(LogCategory.UI, `[Core.UI] onClosed() threw for "${key}".`, error);
            }
            try {
                this.m_events.publish("closed", {
                    key,
                    ui: record.ui,
                    node: record.node,
                    destroyed: evicted,
                });
            }
            catch (error) {
                CoreLog.error(LogCategory.UI, `[Core.UI] closed event subscriber threw for "${key}".`, error);
            }
            if (evicted && record.source === "resource") {
                ResourceManager.getInstance().releaseNode(record.node);
            }
            CoreLog.log(LogCategory.UI, `[Core.UI] closed: ${key}, evicted=${evicted}.`);
            return true;
        });
    }
    // 按已管理的 UIBase 实例关闭界面；未知或未打开实例返回 false。
    closeUIAsync(ui, destroy = false) {
        if (!ui) {
            return Promise.resolve(false);
        }
        const key = this.findKeyByUI(ui);
        if (!key) {
            return Promise.resolve(false);
        }
        return this.closeAsync(key, destroy);
    }
    // 关闭打开栈顶的界面；空栈或栈顶已在关闭时返回 false。
    closeTopAsync(destroy = false) {
        const top = this.topUI;
        if (!top) {
            return Promise.resolve(false);
        }
        return this.closeUIAsync(top, destroy);
    }
    // 查询尚未驱逐的界面实例（可能处于关闭缓存态）；不存在或类型不匹配返回 null。
    getUI(key, component) {
        this.pruneInvalidEntries();
        const record = this.m_records.get(key);
        if (!record) {
            return null;
        }
        if (component && !(record.ui instanceof component)) {
            return null;
        }
        return record.ui;
    }
    // 查询指定 key 当前是否处于已提交打开状态。
    isOpen(key) {
        var _a;
        this.pruneInvalidEntries();
        return ((_a = this.m_records.get(key)) === null || _a === void 0 ? void 0 : _a.isOpen) === true;
    }
    // 返回从底到顶的打开栈快照；后续栈变化不影响旧快照。
    getStackSnapshot() {
        this.pruneInvalidEntries();
        return this.m_stack.map((record) => record.ui);
    }
    // 取消全部待加载和在途加载，清空打开栈与缓存，归还资源 UI 并停用场景 UI（不播放关闭动画）。
    clearAll(destroy = true) {
        this.m_generation++;
        const queued = this.m_loadingQueue.splice(0, this.m_loadingQueue.length);
        for (const req of queued) {
            req.canceled = true;
            this.m_loadingMap.delete(req.key);
            req.resolveOpen(null);
            req.resolveDone();
        }
        for (const pending of this.m_loadingMap.values()) {
            pending.canceled = true;
        }
        this.m_closingSet.clear();
        const records = [...this.m_records.values()];
        this.m_records.clear();
        this.m_stack.length = 0;
        for (const record of records) {
            const wasOpen = record.isOpen;
            record.isOpen = false;
            if (isValid(record.node, true)) {
                record.node.active = false;
            }
            if (wasOpen && isValid(record.ui, true)) {
                try {
                    record.ui.onClosed();
                }
                catch (error) {
                    CoreLog.error(LogCategory.UI, `[Core.UI] onClosed() threw during clearAll for "${record.key}".`, error);
                }
            }
            if (record.source === "resource" && destroy) {
                ResourceManager.getInstance().releaseNode(record.node);
            }
        }
        CoreLog.log(LogCategory.UI, `[Core.UI] clearAll completed (destroy=${destroy}).`);
    }
    processLoadingQueue() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.m_isProcessingQueue) {
                return;
            }
            this.m_isProcessingQueue = true;
            try {
                while (this.m_loadingQueue.length > 0) {
                    const request = this.m_loadingQueue.shift();
                    yield this.executeLoadRequest(request);
                }
            }
            finally {
                this.m_isProcessingQueue = false;
            }
        });
    }
    executeLoadRequest(request) {
        return __awaiter(this, void 0, void 0, function* () {
            request.started = true;
            let acquiredNode = null;
            try {
                if (request.canceled || this.m_generation !== request.generation || !isValid(this, true) || !isValid(this.node, true)) {
                    request.resolveOpen(null);
                    return;
                }
                acquiredNode = yield ResourceManager.getInstance().getNodeAsync(request.bundle, request.path, this.node);
                if (request.canceled || this.m_generation !== request.generation || !isValid(this, true) || !isValid(this.node, true)) {
                    ResourceManager.getInstance().releaseNode(acquiredNode);
                    acquiredNode = null;
                    request.resolveOpen(null);
                    return;
                }
                const uiComponents = acquiredNode.getComponents(UIBase);
                if (uiComponents.length !== 1) {
                    throw new Error(`UI Prefab "${request.bundle}/${request.path}" root node must have exactly one UIBase component (found ${uiComponents.length}).`);
                }
                const ui = uiComponents[0];
                if (request.component && !(ui instanceof request.component)) {
                    throw new Error(`UI Prefab "${request.bundle}/${request.path}" root UIBase does not match "${request.component.name}".`);
                }
                const record = {
                    key: request.key,
                    source: "resource",
                    ui,
                    node: acquiredNode,
                    cache: request.cache,
                    isOpen: false,
                };
                this.m_records.set(request.key, record);
                try {
                    this.activateAndCommitOpen(record, request.params);
                }
                catch (error) {
                    this.m_records.delete(request.key);
                    this.removeFromStack(record);
                    throw error;
                }
                acquiredNode = null;
                request.resolveOpen(ui);
            }
            catch (error) {
                if (acquiredNode) {
                    ResourceManager.getInstance().releaseNode(acquiredNode);
                }
                CoreLog.error(LogCategory.UI, `[Core.UI] openAsync failed: ${request.key}`, error);
                request.rejectOpen(error);
            }
            finally {
                if (this.m_loadingMap.get(request.key) === request) {
                    this.m_loadingMap.delete(request.key);
                }
                request.resolveDone();
            }
        });
    }
    activateAndCommitOpen(record, params) {
        if (params !== undefined) {
            record.ui.setParameters(params);
        }
        if (record.node.parent !== this.node) {
            this.node.addChild(record.node);
        }
        record.node.setSiblingIndex(Math.max(0, this.node.children.length - 1));
        record.node.active = true;
        this.removeFromStack(record);
        this.m_stack.push(record);
        record.isOpen = true;
        record.ui.onOpened();
        try {
            this.m_events.publish("opened", {
                key: record.key,
                ui: record.ui,
                node: record.node,
            });
        }
        catch (error) {
            CoreLog.error(LogCategory.UI, `[Core.UI] opened event subscriber threw for "${record.key}".`, error);
        }
        CoreLog.log(LogCategory.UI, `[Core.UI] opened: ${record.key}`);
    }
    removeFromStack(record) {
        const idx = this.m_stack.indexOf(record);
        if (idx >= 0) {
            this.m_stack.splice(idx, 1);
        }
    }
    findKeyByUI(ui) {
        for (const [key, record] of this.m_records.entries()) {
            if (record.ui === ui) {
                return key;
            }
        }
        return null;
    }
    pruneInvalidEntries() {
        for (const [key, record] of [...this.m_records.entries()]) {
            if (!isValid(record.node, true) || !isValid(record.ui, true)) {
                this.m_records.delete(key);
                this.removeFromStack(record);
                if (record.source === "resource") {
                    ResourceManager.getInstance().releaseNode(record.node);
                }
            }
        }
    }
};
UIManager.m_instance = null;
UIManager = UIManager_1 = __decorate([
    ccclass("hysf.UIManager")
], UIManager);
export { UIManager };
// 仅供内部单元测试重置 UIManager 静态引用，不从包根导出。
export function resetUIManagerForTests() {
    const existing = UIManager.tryGetInstance();
    if (existing) {
        existing.clearAll(true);
    }
    UIManager.m_instance = null;
}
