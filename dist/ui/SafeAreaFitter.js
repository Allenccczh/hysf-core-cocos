var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var SafeAreaFitter_1;
import { _decorator, Component, sys, view, Widget } from "cc";
const { ccclass, property } = _decorator;
// 独立安全区容器适配组件：保留设备顶部与左右安全区，底部始终贴屏，支持屏幕旋转与窗口尺寸变化。
let SafeAreaFitter = SafeAreaFitter_1 = class SafeAreaFitter extends Component {
    constructor() {
        super(...arguments);
        /** 在设备顶部安全区之上额外追加的顶部留白（UI 坐标单位，默认 0）。 */
        this.topPadding = 0;
        this.m_lastVisibleWidth = -1;
        this.m_lastVisibleHeight = -1;
        this.m_lastSafeX = -1;
        this.m_lastSafeY = -1;
        this.m_lastSafeWidth = -1;
        this.m_lastSafeHeight = -1;
        this.m_lastTopPadding = Number.NaN;
    }
    // 根据可见区域尺寸、设备安全区矩形与额外顶部留白计算 Widget 四边内边距。
    static computeInsets(visibleSize, safeRect, topPadding = 0) {
        const extraTop = Number.isFinite(topPadding) ? Math.max(0, topPadding) : 0;
        const left = Math.max(0, safeRect.x);
        const right = Math.max(0, visibleSize.width - (safeRect.x + safeRect.width));
        const top = Math.max(0, visibleSize.height - (safeRect.y + safeRect.height)) + extraTop;
        return {
            top,
            bottom: 0,
            left,
            right,
        };
    }
    onEnable() {
        this.refresh(true);
    }
    update() {
        this.refresh(false);
    }
    // 主动检查并应用最新安全区；force=true 时无论尺寸是否变化都重新写入 Widget。
    refresh(force = true) {
        var _a;
        const visibleSize = view.getVisibleSize();
        const safeRect = sys.getSafeAreaRect();
        const padding = Number.isFinite(this.topPadding) ? Math.max(0, this.topPadding) : 0;
        const changed = force
            || visibleSize.width !== this.m_lastVisibleWidth
            || visibleSize.height !== this.m_lastVisibleHeight
            || safeRect.x !== this.m_lastSafeX
            || safeRect.y !== this.m_lastSafeY
            || safeRect.width !== this.m_lastSafeWidth
            || safeRect.height !== this.m_lastSafeHeight
            || padding !== this.m_lastTopPadding;
        if (!changed) {
            return;
        }
        this.m_lastVisibleWidth = visibleSize.width;
        this.m_lastVisibleHeight = visibleSize.height;
        this.m_lastSafeX = safeRect.x;
        this.m_lastSafeY = safeRect.y;
        this.m_lastSafeWidth = safeRect.width;
        this.m_lastSafeHeight = safeRect.height;
        this.m_lastTopPadding = padding;
        const insets = SafeAreaFitter_1.computeInsets(visibleSize, safeRect, padding);
        const widget = (_a = this.node.getComponent(Widget)) !== null && _a !== void 0 ? _a : this.node.addComponent(Widget);
        widget.isAlignTop = true;
        widget.isAlignBottom = true;
        widget.isAlignLeft = true;
        widget.isAlignRight = true;
        widget.isAbsoluteTop = true;
        widget.isAbsoluteBottom = true;
        widget.isAbsoluteLeft = true;
        widget.isAbsoluteRight = true;
        widget.top = insets.top;
        widget.bottom = insets.bottom;
        widget.left = insets.left;
        widget.right = insets.right;
        widget.updateAlignment();
    }
};
__decorate([
    property()
], SafeAreaFitter.prototype, "topPadding", void 0);
SafeAreaFitter = SafeAreaFitter_1 = __decorate([
    ccclass("hysf.SafeAreaFitter")
], SafeAreaFitter);
export { SafeAreaFitter };
