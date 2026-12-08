// 注册并选用接入项目提供的应用配置。
export class AppConfig {
    // 注册指定游戏 ID 的配置。
    static register(item) {
        if (this.m_gameConfigMap.has(item.gameID)) {
            throw new Error(`AppConfig already registered for gameID ${item.gameID}.`);
        }
        this.m_gameConfigMap.set(item.gameID, item);
    }
    // 选用指定游戏 ID 对应的已注册配置。
    static setCurrentGameID(gameID) {
        const config = this.m_gameConfigMap.get(gameID);
        if (config === undefined) {
            throw new Error(`AppConfig is not registered for gameID ${gameID}.`);
        }
        this.m_currentAppConfig = config;
    }
    // 返回当前应用的游戏 ID。
    static getGameID() {
        return this.getAppConfig().gameID;
    }
    // 返回当前选用的应用配置。
    static getAppConfig() {
        if (this.m_currentAppConfig === undefined) {
            throw new Error("No AppConfig selected. Call AppConfig.setCurrentGameID() first.");
        }
        return this.m_currentAppConfig;
    }
}
AppConfig.m_gameConfigMap = new Map();
