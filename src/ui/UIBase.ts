import { _decorator, Component } from "cc";
import type { IUIParameterReceiver } from "./IUIParameterReceiver.js";

const { ccclass } = _decorator;

// 所有受 UIManager 管理的界面根组件基类，提供标准化生命周期与退场动画异步钩子。
@ccclass("hysf.UIBase")
export abstract class UIBase<TParams = unknown> extends Component implements IUIParameterReceiver<TParams> {
    // 接收本次打开参数；只保存数据，刷新视图建议放在 onOpened() 中。
    public setParameters(_params: TParams): void {}

    // 参数写入、节点激活并提交打开栈后调用。
    public onOpened(): void {}

    // 关闭提交前调用，派生类可在此播放退场动画并等待结束；抛出异常会中止本次关闭。
    public onClosingAsync(): Promise<void> {
        return Promise.resolve();
    }

    // 关闭提交并移出打开栈后调用；异常仅记录日志，不回滚关闭结果。
    public onClosed(): void {}
}
