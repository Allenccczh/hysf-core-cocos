import { Component } from "cc";
import type { IUIParameterReceiver } from "./IUIParameterReceiver.js";
export declare abstract class UIBase<TParams = unknown> extends Component implements IUIParameterReceiver<TParams> {
    setParameters(_params: TParams): void;
    onOpened(): void;
    onClosingAsync(): Promise<void>;
    onClosed(): void;
}
