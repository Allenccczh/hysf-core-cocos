var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { _decorator, Component } from "cc";
const { ccclass } = _decorator;
// 所有受 UIManager 管理的界面根组件基类，提供标准化生命周期与退场动画异步钩子。
let UIBase = class UIBase extends Component {
    // 接收本次打开参数；只保存数据，刷新视图建议放在 onOpened() 中。
    setParameters(_params) { }
    // 参数写入、节点激活并提交打开栈后调用。
    onOpened() { }
    // 关闭提交前调用，派生类可在此播放退场动画并等待结束；抛出异常会中止本次关闭。
    onClosingAsync() {
        return Promise.resolve();
    }
    // 关闭提交并移出打开栈后调用；异常仅记录日志，不回滚关闭结果。
    onClosed() { }
};
UIBase = __decorate([
    ccclass("hysf.UIBase")
], UIBase);
export { UIBase };
