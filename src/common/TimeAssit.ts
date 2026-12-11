// 补齐两位数字。
function pad2(value: number): string {
    return value < 10 ? `0${value}` : String(value);
}

// 补齐三位毫秒数字。
function pad3(value: number): string {
    if (value < 10) {
        return `00${value}`;
    }
    if (value < 100) {
        return `0${value}`;
    }
    return String(value);
}

// 提供基于设备系统时钟与本地时区的 Unix 秒、周期重置边界及纯数字时间格式化。
export class TimeAssit {
    // 取得当前完整的 Unix 秒数。
    public static getCurrentTime(): number {
        return Math.floor(Date.now() / 1000);
    }

    // 取得当前 Unix 毫秒数。
    public static getCurrentTimeMs(): number {
        return Date.now();
    }

    // 计算严格晚于指定 Unix 秒的下一次本地每日重置时刻（hour 范围 0..24，24 表示次日零点）。
    public static getNextResetTime(timeSeconds: number, hour: number): number {
        if (!Number.isInteger(hour) || hour < 0 || hour > 24) {
            throw new RangeError(`Reset hour must be an integer between 0 and 24. Received: ${hour}.`);
        }
        const local = new Date(timeSeconds * 1000);
        const candidate = new Date(local.getFullYear(), local.getMonth(), local.getDate(), hour, 0, 0, 0);
        if (Math.floor(candidate.getTime() / 1000) <= timeSeconds) {
            candidate.setDate(candidate.getDate() + 1);
        }
        return Math.floor(candidate.getTime() / 1000);
    }

    // 计算严格早于指定 Unix 秒的上一次本地每日重置时刻（hour 范围 0..24）。
    public static getLastResetTime(timeSeconds: number, hour: number): number {
        if (!Number.isInteger(hour) || hour < 0 || hour > 24) {
            throw new RangeError(`Reset hour must be an integer between 0 and 24. Received: ${hour}.`);
        }
        const local = new Date(timeSeconds * 1000);
        const candidate = new Date(local.getFullYear(), local.getMonth(), local.getDate(), hour, 0, 0, 0);
        if (Math.floor(candidate.getTime() / 1000) >= timeSeconds) {
            candidate.setDate(candidate.getDate() - 1);
        }
        return Math.floor(candidate.getTime() / 1000);
    }

    // 计算严格晚于指定时刻（默认当前时间）的下一个本地周一零点（Unix 秒）。
    public static getNextWeekStartTime(timeSeconds: number = this.getCurrentTime()): number {
        const local = new Date(timeSeconds * 1000);
        // JS getDay(): 0=周日, 1=周一, ..., 6=周六。
        let daysUntilMonday = (1 - local.getDay() + 7) % 7;
        if (daysUntilMonday === 0) {
            daysUntilMonday = 7;
        }
        const nextMonday = new Date(local.getFullYear(), local.getMonth(), local.getDate() + daysUntilMonday, 0, 0, 0, 0);
        return Math.floor(nextMonday.getTime() / 1000);
    }

    // 计算严格晚于指定时刻（默认当前时间）的下个月首日零点（Unix 秒）。
    public static getNextMonthStartTime(timeSeconds: number = this.getCurrentTime()): number {
        const local = new Date(timeSeconds * 1000);
        const nextMonth = new Date(local.getFullYear(), local.getMonth() + 1, 1, 0, 0, 0, 0);
        return Math.floor(nextMonth.getTime() / 1000);
    }

    // 计算目标 Unix 秒距当前时刻的剩余秒数。
    public static getRemainTime(targetSeconds: number): number {
        return targetSeconds - this.getCurrentTime();
    }

    // 将秒数格式化为 MM:SS（非正数返回 00:00）。
    public static formatMMSS(totalSeconds: number): string {
        if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
            return "00:00";
        }
        const whole = Math.floor(totalSeconds);
        const minutes = Math.floor(whole / 60);
        const seconds = whole % 60;
        return `${pad2(minutes)}:${pad2(seconds)}`;
    }

    // 将秒数格式化为 HH:MM:SS（非正数返回 00:00:00）。
    public static formatHHMMSS(totalSeconds: number): string {
        if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
            return "00:00:00";
        }
        const whole = Math.floor(totalSeconds);
        const hours = Math.floor(whole / 3600);
        const minutes = Math.floor((whole % 3600) / 60);
        const seconds = whole % 60;
        return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
    }

    // 将毫秒数格式化为 HH:MM:SS.mmm（非正数返回 00:00:00.000）。
    public static formatHHMMSSMs(totalMs: number): string {
        if (!Number.isFinite(totalMs) || totalMs <= 0) {
            return "00:00:00.000";
        }
        const whole = Math.floor(totalMs);
        const hours = Math.floor(whole / 3_600_000);
        const minutes = Math.floor((whole % 3_600_000) / 60_000);
        const seconds = Math.floor((whole % 60_000) / 1000);
        const ms = whole % 1000;
        return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}.${pad3(ms)}`;
    }
}
