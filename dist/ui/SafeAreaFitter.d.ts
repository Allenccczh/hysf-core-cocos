import { Component } from "cc";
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
export declare class SafeAreaFitter extends Component {
    /** 在设备顶部安全区之上额外追加的顶部留白（UI 坐标单位，默认 0）。 */
    topPadding: number;
    private m_lastVisibleWidth;
    private m_lastVisibleHeight;
    private m_lastSafeX;
    private m_lastSafeY;
    private m_lastSafeWidth;
    private m_lastSafeHeight;
    private m_lastTopPadding;
    static computeInsets(visibleSize: {
        readonly width: number;
        readonly height: number;
    }, safeRect: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    }, topPadding?: number): SafeAreaInsets;
    protected onEnable(): void;
    protected update(): void;
    refresh(force?: boolean): void;
}
