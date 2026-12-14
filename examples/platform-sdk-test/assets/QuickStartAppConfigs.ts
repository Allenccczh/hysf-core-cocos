import type { AppConfigItem } from "@hysf/core-cocos";

/** 测试工程各马甲共用的远程配置地址。 */
const CONFIG_URL = "https://naodthbdl.xmqixiang.cn/hysf/allen/configTest.json";

/** 平台 SDK 测试 Game ID，同时作为默认预览 ID。 */
export const MAIN_GAME_ID = 1;

/** 马甲包 Game ID：毛线解解压。 */
export const GAME_ID_5386 = 5386;

/** 马甲包 Game ID：清场高手。 */
export const GAME_ID_9086 = 9086;

/** 本次出包或预览选用的当前 Game ID。切换马甲出包时修改此值。 */
export const CURRENT_GAME_ID = 5386;

/** 可选：用于测试 savePictureToAlbum 的本地路径或网络图片 URL。 */
export const TEST_ALBUM_IMAGE_PATH = "";

/**
 * 集中定义项目所有马甲包的 AppConfigItem（与 Unity 工程 QuickStartAppConfigs 对齐）。
 * 出包测试前请确认 CURRENT_GAME_ID 与构建面板 AppID 匹配，并按需补充快手／B 站／分享／订阅配置。
 */
export const APP_CONFIGS: readonly AppConfigItem[] = [
    {
        gameID: MAIN_GAME_ID,
        configUrl: CONFIG_URL,
        name: "平台 SDK 测试",
        wechatAdID: "adunit-2ba128c6493debe",
        wechatIAdID: "adunit-5af6b6dd7f2fbf4",
        byteAdID: "8851bbag9j531e8kp",
        byteIAdID: "1a2pceini9d818aaj",
        ksAdID: "",
        ksIAdID: "",
        blAdID: "",
    },
    {
        gameID: GAME_ID_5386,
        configUrl: CONFIG_URL,
        name: "毛线解解压",
        wechatAdID: "adunit-68aed30d8ba7693b",
        wechatIAdID: "adunit-e7f1b894facbf062",
        byteAdID: "1qjj92kqhqo2e8fb13",
        byteIAdID: "f8i09g371d97lhlkp3",
        ksAdID: "",
        ksIAdID: "",
        blAdID: "",
    },
    {
        gameID: GAME_ID_9086,
        configUrl: CONFIG_URL,
        name: "清场高手",
        wechatAdID: "adunit-a244e2678324ec69",
        wechatIAdID: "adunit-65618522ee9ed631",
        byteAdID: "4jd0c147d9cac5eg2d",
        byteIAdID: "33f9206k83d71df6h5",
        ksAdID: "",
        ksIAdID: "",
        blAdID: "",
    },
];
