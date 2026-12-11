import { _decorator, Component, sys, view, Widget } from "cc";

const { ccclass, property } = _decorator;

export interface SafeAreaInsets {
    /** 顶部避让留白（含 topPadding，单位为 UI 设计坐标）。 */
    readonly top: number;
    /** 底部留白（恒为 0，保持底部贴屏）。 */
    readonly bottom: number;
    /** 左侧避让留白（单位为 UI 设计坐标）。 */
    readonly left: number;
    /** 右侧避让留白（单位为 UI 设计坐标）。 */
    readonly right: number;
}

// 独立安全区容器适配组件：保留设备顶部与左右安全区，底部始终贴屏，支持屏幕旋转与窗口尺寸变化。
@ccclass("hysf.SafeAreaFitter")
export class SafeAreaFitter extends Component {
    /** 在设备顶部安全区之上额外追加的顶部留白（UI 坐标单位，默认 0）。 */
    @property()
    public topPadding = 0;

    private m_lastVisibleWidth = -1;
    private m_lastVisibleHeight = -1;
    private m_lastSafeX = -1;
    private m_lastSafeY = -1;
    private m_lastSafeWidth = -1;
    private m_lastSafeHeight = -1;
    private m_lastTopPadding = Number.NaN;

    // 根据可见区域尺寸、设备安全区矩形与额外顶部留白计算 Widget 四边内边距。
    public static computeInsets(
        visibleSize: { readonly width: number; readonly height: number },
        safeRect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
        topPadding = 0,
    ): SafeAreaInsets {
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

    protected override onEnable(): void {
        this.refresh(true);
    }

    protected override update(): void {
        this.refresh(false);
    }

    // 主动检查并应用最新安全区；force=true 时无论尺寸是否变化都重新写入 Widget。
    public refresh(force = true): void {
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

        const insets = SafeAreaFitter.computeInsets(visibleSize, safeRect, padding);
        const widget = this.node.getComponent(Widget) ?? this.node.addComponent(Widget);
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
}
