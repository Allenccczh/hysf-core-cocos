const m_gameConfigMap = new Map();
let m_currentAppConfig;
// 注册并选用接入项目提供的应用配置。
export class AppConfig {
    // 注册指定游戏 ID 的配置。
    static register(item) {
        if (!Number.isInteger(item.gameID) || item.gameID <= 0) {
            throw new Error(`AppConfig gameID must be a positive integer. Received: ${item.gameID}.`);
        }
        if (m_gameConfigMap.has(item.gameID)) {
            throw new Error(`AppConfig already registered for gameID ${item.gameID}.`);
        }
        m_gameConfigMap.set(item.gameID, item);
    }
    // 选用指定游戏 ID 对应的已注册配置，重复选用当前 ID 时保持幂等。
    static setCurrentGameID(gameID) {
        if ((m_currentAppConfig === null || m_currentAppConfig === void 0 ? void 0 : m_currentAppConfig.gameID) === gameID) {
            return;
        }
        const config = m_gameConfigMap.get(gameID);
        if (config === undefined) {
            throw new Error(`AppConfig is not registered for gameID ${gameID}.`);
        }
        m_currentAppConfig = config;
    }
    // 返回当前应用的游戏 ID。
    static getGameID() {
        return this.getAppConfig().gameID;
    }
    // 返回当前选用的应用配置。
    static getAppConfig() {
        if (m_currentAppConfig === undefined) {
            throw new Error("No AppConfig selected. Call AppConfig.setCurrentGameID() first.");
        }
        return m_currentAppConfig;
    }
}
// 仅供内部单元测试重置模块状态，不从包根导出。
export function resetAppConfigForTests() {
    m_gameConfigMap.clear();
    m_currentAppConfig = undefined;
}
