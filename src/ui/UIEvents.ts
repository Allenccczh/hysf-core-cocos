import type { Node } from "cc";
import type { UIBase } from "./UIBase.js";

export interface UIOpenedEvent {
    /** 界面在 UIManager 中的唯一索引键。 */
    readonly key: string;
    /** 已提交打开的 UIBase 组件实例。 */
    readonly ui: UIBase;
    /** 界面根节点。 */
    readonly node: Node;
}

export interface UIClosedEvent {
    /** 界面在 UIManager 中的唯一索引键。 */
    readonly key: string;
    /** 已关闭的 UIBase 组件实例。 */
    readonly ui: UIBase;
    /** 界面根节点。 */
    readonly node: Node;
    /** 是否已从 UIManager 缓存中驱逐（资源界面归还 ResourceManager，场景界面仅解除记录并停用）。 */
    readonly destroyed: boolean;
}

export interface UIEventMap {
    /** 界面完成参数注入、入栈与 onOpened() 后发布。 */
    readonly opened: UIOpenedEvent;
    /** 界面完成关闭提交、出栈与 onClosed() 后发布。 */
    readonly closed: UIClosedEvent;
}
