import { PLATFORM_TYPE } from "../PlatformType.js";
export declare class ContentVariant {
    private static m_localContentGameID;
    private static m_localContentPlatformType;
    static set localContentGameID(value: number | null);
    static set localContentPlatformType(value: PLATFORM_TYPE | null);
    static getGameID(): number;
    static getPlatformType(): PLATFORM_TYPE;
    static isVariant(gameID: number, platformType: PLATFORM_TYPE): boolean;
    private static canUseLocalOverride;
    private static readOverride;
    private static parseGameID;
    private static parsePlatformType;
}
