export interface AppConfigItem {
    gameID: number;
    name: string;
    titleNode?: string;
    byteAdID?: string;
    byteIAdID?: string;
    dyShareIds?: string[];
    wechatAdID?: string;
    wechatIAdID?: string;
    KsAdID?: string;
    KsIAdID?: string;
    softInfo?: string;
    tmplIds?: string[];
    dytmplIds?: string[];
    shareIds?: string[];
    shareUrl?: string[];
    contentId?: string[];
    sideBarIcon?: string;
    tencentActionID?: number;
    tencentSecretKey?: string;
    wxappid?: string;
    blAdID?: string;
    blIAdID?: string;
}
export declare class AppConfig {
    private static readonly m_gameConfigMap;
    private static m_currentAppConfig;
    static register(item: AppConfigItem): void;
    static setCurrentGameID(gameID: number): void;
    static getGameID(): number;
    static getAppConfig(): AppConfigItem;
}
