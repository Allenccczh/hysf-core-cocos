import { ResultLoadCommand } from "../load/ResultLoadCommand.js";
import type { PortalLoginResult } from "./PortalLoginService.js";
export declare class PortalLoginCommand extends ResultLoadCommand<PortalLoginResult> {
    constructor(portalUrl: string | (() => string), weight?: number);
    static createDeferred(portalUrl: () => string, weight?: number): PortalLoginCommand;
}
