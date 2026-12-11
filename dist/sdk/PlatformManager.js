import { sys } from "cc";
import { getRuntimePlatformType, initConfig, PLATFORM_TYPE } from "../PlatformType.js";
import { PlatformBl } from "./PlatformBl.js";
import { PlatformBytedance } from "./PlatformBytedance.js";
import { PlatformKs } from "./PlatformKs.js";
import { PlatformInfoWeb } from "./PlatformWeb.js";
import { PlatformWechat } from "./PlatformWechat.js";
import { PlatformInfoWindows } from "./PlatformWindows.js";
let m_managerInstance;
// 按 Creator 实际平台选择并缓存对应的 SDK 适配器。
export class PlatformManager {
    // 由 getInstance 创建管理器。
    constructor() {
        this.m_platforms = new Map();
    }
    // 返回当前运行环境的平台管理器。
    static getInstance() {
        return m_managerInstance !== null && m_managerInstance !== void 0 ? m_managerInstance : (m_managerInstance = new PlatformManager());
    }
    // 初始化实际平台的配置，并保存原生通知的接收方。
    init({ getConfigUrl, onEvent }) {
        const config = initConfig(getConfigUrl);
        this.m_platformType = config.platform;
        this.m_onEvent = onEvent;
        return config;
    }
    // 返回 Creator 报告的操作系统类型。
    getSystemType() {
        return sys.os;
    }
    // 返回实际运行设备的平台类型。
    getDeviceType() {
        return getRuntimePlatformType();
    }
    // 获取当前平台的缓存实例，首次调用时装配原生监听。
    getPlatform() {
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
    createPlatform(type) {
        const forwardEvent = (event, payload) => {
            var _a;
            if (this.m_platformType === type) {
                (_a = this.m_onEvent) === null || _a === void 0 ? void 0 : _a.call(this, event, payload);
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
export function resetPlatformManagerForTests() {
    m_managerInstance = undefined;
}
