export interface AppConfigItem {
    /** 应用配置的游戏 ID，用于注册和选用配置。 */
    gameID: number;
    /** 面向玩家展示的游戏名称。 */
    name: string;
    /** 当前 Game ID 的完整远程配置地址，留空不影响平台初始化。 */
    configUrl?: string;
    /** 接入项目指定的游戏标题节点标识。 */
    titleNode?: string;
    /** 抖音小游戏的激励视频广告位 ID。 */
    byteAdID?: string;
    /** 抖音小游戏的插屏广告位 ID。 */
    byteIAdID?: string;
    /** 抖音分享模板 ID 列表，richKnit 的快手适配也使用此字段。 */
    dyShareIds?: string[];
    /** 微信小游戏的激励视频广告位 ID。 */
    wechatAdID?: string;
    /** 微信小游戏的插屏广告位 ID。 */
    wechatIAdID?: string;
    /** 快手小游戏的激励视频广告位 ID。 */
    ksAdID?: string;
    /** 快手小游戏的插屏广告位 ID。 */
    ksIAdID?: string;
    /**
     * 快手小游戏的激励视频广告位 ID，供旧配置使用。
     * @deprecated 请使用 ksAdID。
     */
    "KsAdID"?: string;
    /**
     * 快手小游戏的插屏广告位 ID，供旧配置使用。
     * @deprecated 请使用 ksIAdID。
     */
    "KsIAdID"?: string;
    /** 加载界面展示的软件编号文本。 */
    softInfo?: string;
    /** 微信小游戏的订阅消息模板 ID 列表。 */
    tmplIds?: string[];
    /** 抖音小游戏的订阅消息模板 ID 列表。 */
    dytmplIds?: string[];
    /** 微信分享图片 ID 列表，与 shareUrl 按下标配对。 */
    shareIds?: string[];
    /** 微信分享图片 URL 列表，与 shareIds 按下标配对。 */
    shareUrl?: string[];
    /** 抖音小游戏用于信息流订阅的内容 ID 列表。 */
    contentId?: string[];
    /** 侧边栏图集中用于展示游戏图标的精灵帧名称。 */
    sideBarIcon?: string;
    /** 腾讯广告小游戏 SDK 的用户行为源 ID。 */
    tencentActionID?: number;
    /** 初始化腾讯广告小游戏 SDK 所用的 secret_key。 */
    tencentSecretKey?: string;
    /** 微信小游戏的 AppID。 */
    wxappid?: string;
    /** 哔哩哔哩小游戏的激励视频广告位 ID。 */
    blAdID?: string;
    /** 哔哩哔哩小游戏的插屏广告位 ID。 */
    blIAdID?: string;
}
export declare class AppConfig {
    static register(item: AppConfigItem): void;
    static setCurrentGameID(gameID: number): void;
    static getGameID(): number;
    static getAppConfig(): AppConfigItem;
}
export declare function resetAppConfigForTests(): void;
