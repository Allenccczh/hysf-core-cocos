export type PlatformData = Record<string, unknown>;
export interface PlatformCallbacks<T = PlatformData> {
    success?: (result: T) => void;
    fail?: (error: unknown) => void;
    cancel?: (result?: unknown) => void;
    complete?: (result?: unknown) => void;
}
export type PlatformRequest = PlatformData & PlatformCallbacks;
export type PlatformAuthState = 0 | 1 | 2;
export interface PlatformLaunchOptions extends PlatformData {
    scene?: string | number;
    from?: string;
    launchFrom?: string;
    launch_from?: string;
    location?: string;
    query?: Record<string, string | number | undefined>;
}
export interface PlatformUpdateManager {
    onCheckForUpdate(callback: (result: {
        hasUpdate: boolean;
    }) => void): void;
    onUpdateReady(callback: () => void): void;
    onUpdateFailed(callback: () => void): void;
    applyUpdate(): void;
}
export interface PlatformUserInfoButton {
    onTap(callback: (result: NativeUserInfo) => void): void;
    destroy(): void;
}
export interface NativeUserInfo extends PlatformData {
    userInfo?: PlatformData;
}
export interface NativeAd {
    show(): PromiseLike<unknown> | void;
    load?(): PromiseLike<unknown> | void;
    destroy?(): void;
    onLoad?(callback: () => void): void;
    offLoad?(callback: () => void): void;
    onClose(callback: (result?: {
        isEnded?: boolean;
    }) => void): void;
    offClose?(callback: (result?: {
        isEnded?: boolean;
    }) => void): void;
    onError?(callback: (error: unknown) => void): void;
    offError?(callback: (error: unknown) => void): void;
}
export interface NativeSdk {
    login?(options: PlatformCallbacks<{
        code?: string;
    }> & {
        force?: boolean;
    }): void;
    getLaunchOptionsSync?(): PlatformLaunchOptions;
    getAppInfoSync?(): PlatformLaunchOptions;
    onShow?(callback: (options: PlatformLaunchOptions) => void): void;
    onAudioInterruptionBegin?(callback: () => void): void;
    onAudioInterruptionEnd?(callback: () => void): void;
    getWindowInfo?(): {
        safeArea?: {
            top: number;
            bottom: number;
        };
    };
    setPreferredFramesPerSecond?(frameRate: number): void;
    createRewardedVideoAd?(options: {
        adUnitId: string;
    }): NativeAd | null | undefined;
    createInterstitialAd?(options: {
        adUnitId: string;
    }): NativeAd | null | undefined;
    showShareMenu?(options: PlatformData): void;
    shareAppMessage?(options: PlatformRequest): void;
    onShareAppMessage?(callback: () => PlatformData): void;
    onShareTimeline?(callback: () => PlatformData): void;
    onAddToFavorites?(callback: () => PlatformData): void;
    authorize?(options: PlatformRequest & {
        scope: string;
    }): void;
    getSetting?(options: PlatformCallbacks<{
        authSetting?: Record<string, boolean>;
        subscriptionsSetting?: unknown;
    }> & {
        withSubscriptions?: boolean;
    }): void;
    openSetting?(options: PlatformRequest): void;
    getUserInfo?(options: PlatformCallbacks<NativeUserInfo>): void;
    createUserInfoButton?(options: PlatformData): PlatformUserInfoButton;
    checkScene?(options: PlatformCallbacks<{
        isExist?: boolean;
    }> & {
        scene: string;
    }): void;
    checkSliderBarIsAvailable?(options: PlatformCallbacks<{
        isExist?: boolean;
    }>): void;
    navigateToScene?(options: PlatformRequest & {
        scene: string;
    }): void;
    requestSubscribeMessage?(options: PlatformRequest & {
        tmplIds: string[];
    }): void;
    checkFeedSubscribeStatus?(options: PlatformCallbacks<{
        status?: boolean;
    }> & {
        type: string;
        scene: number;
    }): void;
    requestFeedSubscribe?(options: PlatformRequest & {
        type: string;
        scene: number;
        contentIDs: string[];
    }): void;
    setUserCloudStorage?(options: PlatformRequest & {
        KVDataList: {
            key: string;
            value: string;
        }[];
    }): void;
    addShortcut?(options: PlatformRequest): void;
    checkShortcut?(options: PlatformRequest): void;
    addCommonUse?(options: PlatformRequest): void;
    checkIsAddedToMyMiniProgram?(options: PlatformCallbacks<{
        added?: boolean;
    }>): void;
    saveImageToPhotosAlbum?(options: PlatformRequest & {
        filePath: string;
    }): void;
    downloadFile?(options: PlatformCallbacks<{
        tempFilePath?: string;
        statusCode?: number;
    }> & {
        url: string;
    }): void;
    vibrateShort?(options?: PlatformRequest): void;
    restartMiniProgramSync?(): void;
    exitMiniProgram?(options?: PlatformRequest): void;
    reportScene?(options: PlatformRequest & {
        sceneId: number;
        costTime: number;
    }): void;
    getUpdateManager?(): PlatformUpdateManager;
    getLogManager?(options: PlatformData): {
        log(...args: unknown[]): void;
    };
}
