import { sys } from "cc";
import { getRuntimePlatformType, initConfig, PLATFORM_TYPE } from "../PlatformType.js";
import type { PlatformBase, PlatformEventHandler } from "./PlatformBase.js";
import { PlatformBl } from "./PlatformBl.js";
import { PlatformBytedance } from "./PlatformBytedance.js";
import { PlatformKs } from "./PlatformKs.js";
import { PlatformInfoWeb } from "./PlatformWeb.js";
import { PlatformWechat } from "./PlatformWechat.js";
import { PlatformInfoWindows } from "./PlatformWindows.js";

export interface PlatformInitOptions {
    /** 为实际运行的平台提供配置地址。 */
    getConfigUrl: (platform: PLATFORM_TYPE) => string;
    /** 接收当前平台适配器转发的原生通知。 */
    onEvent?: PlatformEventHandler;
}

let m_managerInstance: PlatformManager | undefined;

// 按 Creator 实际平台选择并缓存对应的 SDK 适配器。
export class PlatformManager {
    private readonly m_platforms = new Map<PLATFORM_TYPE, PlatformBase>();
    private m_platformType?: PLATFORM_TYPE;
    private m_onEvent?: PlatformEventHandler;

    // 由 getInstance 创建管理器。
    private constructor() {}

    // 返回当前运行环境的平台管理器。
    public static getInstance(): PlatformManager {
        return m_managerInstance ??= new PlatformManager();
    }

    // 初始化实际平台的配置，并保存原生通知的接收方。
    public init({ getConfigUrl, onEvent }: PlatformInitOptions): ReturnType<typeof initConfig> {
        const config = initConfig(getConfigUrl);
        this.m_platformType = config.platform;
        this.m_onEvent = onEvent;
        return config;
    }

    // 返回 Creator 报告的操作系统类型。
    public getSystemType(): string {
        return sys.os;
    }

    // 返回实际运行设备的平台类型。
    public getDeviceType(): PLATFORM_TYPE {
        return getRuntimePlatformType();
    }

    // 获取当前平台的缓存实例，首次调用时装配原生监听。
    public getPlatform(): PlatformBase {
        const type = this.m_platformType;
        if (type === undefined) {
            throw new Error("Call PlatformManager.init() before getPlatform().");
        }
        let platform = this.m_platforms.get(type);
        if (!platform) {
            platform = this.createPlatform(type);
            this.m_platforms.set(type, platform);
        }
        platform.initNative();
        return platform;
    }

    // 按实际平台创建具体适配器并接入事件转发。
    private createPlatform(type: PLATFORM_TYPE): PlatformBase {
        const forwardEvent: PlatformEventHandler = (event, payload) => {
            if (this.m_platformType === type) {
                this.m_onEvent?.(event, payload);
            }
        };
        switch (type) {
            case PLATFORM_TYPE.WECHAT:
                return new PlatformWechat(forwardEvent);
            case PLATFORM_TYPE.BYTEDANCE:
                return new PlatformBytedance(forwardEvent);
            case PLATFORM_TYPE.BILIBILI:
                return new PlatformBl(forwardEvent);
            case PLATFORM_TYPE.KUAISHOU:
                return new PlatformKs(forwardEvent);
            case PLATFORM_TYPE.WEBMOBILE:
                return new PlatformInfoWeb();
            case PLATFORM_TYPE.WINDOWS:
                return new PlatformInfoWindows();
        }
    }
}

// 仅供内部单元测试重置单例状态，不从包根导出。
export function resetPlatformManagerForTests(): void {
    m_managerInstance = undefined;
}
