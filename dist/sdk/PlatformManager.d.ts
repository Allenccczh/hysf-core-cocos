import { initConfig, PLATFORM_TYPE } from "../PlatformType.js";
import type { PlatformBase, PlatformEventHandler } from "./PlatformBase.js";
export interface PlatformInitOptions {
    /** 为实际运行的平台提供配置地址。 */
    getConfigUrl: (platform: PLATFORM_TYPE) => string;
    /** 接收当前平台适配器转发的原生通知。 */
    onEvent?: PlatformEventHandler;
}
export declare class PlatformManager {
    private readonly m_platforms;
    private m_platformType?;
    private m_onEvent?;
    private constructor();
    static getInstance(): PlatformManager;
    init({ getConfigUrl, onEvent }: PlatformInitOptions): ReturnType<typeof initConfig>;
    getSystemType(): string;
    getDeviceType(): PLATFORM_TYPE;
    getPlatform(): PlatformBase;
    private createPlatform;
}
export declare function resetPlatformManagerForTests(): void;
