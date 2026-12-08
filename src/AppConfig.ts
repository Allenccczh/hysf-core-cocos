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

// 注册并选用接入项目提供的应用配置。
export class AppConfig {
    private static readonly m_gameConfigMap = new Map<number, AppConfigItem>();
    private static m_currentAppConfig: AppConfigItem | undefined;

    // 注册指定游戏 ID 的配置。
    public static register(item: AppConfigItem): void {
        if (this.m_gameConfigMap.has(item.gameID)) {
            throw new Error(`AppConfig already registered for gameID ${item.gameID}.`);
        }
        this.m_gameConfigMap.set(item.gameID, item);
    }

    // 选用指定游戏 ID 对应的已注册配置。
    public static setCurrentGameID(gameID: number): void {
        const config = this.m_gameConfigMap.get(gameID);
        if (config === undefined) {
            throw new Error(`AppConfig is not registered for gameID ${gameID}.`);
        }
        this.m_currentAppConfig = config;
    }

    // 返回当前应用的游戏 ID。
    public static getGameID(): number {
        return this.getAppConfig().gameID;
    }

    // 返回当前选用的应用配置。
    public static getAppConfig(): AppConfigItem {
        if (this.m_currentAppConfig === undefined) {
            throw new Error("No AppConfig selected. Call AppConfig.setCurrentGameID() first.");
        }
        return this.m_currentAppConfig;
    }
}
