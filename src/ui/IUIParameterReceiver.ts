// 供 UI 面板组件实现的强类型打开参数接收接口。
export interface IUIParameterReceiver<TParams = unknown> {
    /** 接收本次打开传入的参数；保证早于 onOpened() 调用，但不保证早于 onLoad()/onEnable()。 */
    setParameters(params: TParams): void;
}
