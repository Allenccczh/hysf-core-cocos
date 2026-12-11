import { Component } from "cc";
import type { Constructor } from "cc";
import type { IEventBus } from "../common/Events/EventBus.js";
import { UIBase } from "./UIBase.js";
import type { UIEventMap } from "./UIEvents.js";
export interface OpenUIOptions<TUI extends UIBase = UIBase, TParams = unknown> {
    /** 所在 AssetManager.Bundle 名称。 */
    readonly bundle: string;
    /** Prefab 在 Bundle 内的相对路径。 */
    readonly path: string;
    /** 可选唯一索引键，默认使用 `${bundle}:${path}`（区分大小写）。 */
    readonly key?: string;
    /** 可选打开参数；不为 undefined 时在 onOpened() 前传入 setParameters()。 */
    readonly params?: TParams;
    /** 关闭时是否默认保留缓存（默认 true）。 */
    readonly cache?: boolean;
    /** 可选根组件类型校验，用于运行时确认加载结果匹配预期 UIBase 子类。 */
    readonly component?: Constructor<TUI>;
}
export declare class UIManager extends Component {
    private static m_instance;
    private readonly m_events;
    private readonly m_records;
    private readonly m_stack;
    private readonly m_loadingQueue;
    private readonly m_loadingMap;
    private readonly m_closingSet;
    private m_isProcessingQueue;
    private m_generation;
    static getInstance(): UIManager;
    static tryGetInstance(): UIManager | null;
    static makeKey(bundle: string, path: string): string;
    get events(): IEventBus<UIEventMap>;
    get topUI(): UIBase | null;
    protected onLoad(): void;
    protected onDestroy(): void;
    openAsync<TUI extends UIBase = UIBase, TParams = unknown>(options: OpenUIOptions<TUI, TParams>): Promise<TUI | null>;
    openSceneUI<TUI extends UIBase = UIBase, TParams = unknown>(key: string, ui: TUI, params?: TParams): TUI | null;
    closeAsync(key: string, destroy?: boolean): Promise<boolean>;
    closeUIAsync(ui: UIBase | null | undefined, destroy?: boolean): Promise<boolean>;
    closeTopAsync(destroy?: boolean): Promise<boolean>;
    getUI<TUI extends UIBase = UIBase>(key: string, component?: Constructor<TUI>): TUI | null;
    isOpen(key: string): boolean;
    getStackSnapshot(): readonly UIBase[];
    clearAll(destroy?: boolean): void;
    private processLoadingQueue;
    private executeLoadRequest;
    private activateAndCommitOpen;
    private removeFromStack;
    private findKeyByUI;
    private pruneInvalidEntries;
}
export declare function resetUIManagerForTests(): void;
