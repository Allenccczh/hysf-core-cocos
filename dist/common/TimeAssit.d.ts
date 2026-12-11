export declare class TimeAssit {
    static getCurrentTime(): number;
    static getCurrentTimeMs(): number;
    static getNextResetTime(timeSeconds: number, hour: number): number;
    static getLastResetTime(timeSeconds: number, hour: number): number;
    static getNextWeekStartTime(timeSeconds?: number): number;
    static getNextMonthStartTime(timeSeconds?: number): number;
    static getRemainTime(targetSeconds: number): number;
    static formatMMSS(totalSeconds: number): string;
    static formatHHMMSS(totalSeconds: number): string;
    static formatHHMMSSMs(totalMs: number): string;
}
