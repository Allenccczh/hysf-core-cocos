export declare enum PLATFORM_TYPE {
    WINDOWS = 0,
    WEBMOBILE = 1,
    BYTEDANCE = 2,
    WECHAT = 3,
    BILIBILI = 4,
    KUAISHOU = 5
}
export declare function getRuntimePlatformType(): PLATFORM_TYPE;
export declare function initConfig(getConfigUrl: (platform: PLATFORM_TYPE) => string): {
    platform: PLATFORM_TYPE;
    configUrl: string;
};
