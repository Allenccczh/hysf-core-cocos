import { Command } from "../common/Commands/Command.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
// 带权重与连续进度（0..1）的加载步骤基类，继承自五状态 Command。
export class LoadCommand extends Command {
    constructor(weight = 1, statusText = "", name) {
        super();
        this.m_progress = 0;
        if (!Number.isFinite(weight) || weight <= 0) {
            throw new RangeError(`LoadCommand weight must be a finite positive number. Received: ${weight}.`);
        }
        this.m_weight = weight;
        this.m_statusText = statusText;
        this.m_customName = name;
    }
    // 返回本步骤权重。
    get weight() {
        return this.m_weight;
    }
    // 返回当前步骤进度，范围为 0..1。
    get progress() {
        return this.m_progress;
    }
    // 返回按权重换算的进度贡献值。
    get weightedProgress() {
        return this.m_progress * this.m_weight;
    }
    // 返回当前步骤的展示状态文本。
    get statusText() {
        return this.m_statusText;
    }
    getCommandName() {
        var _a;
        return (_a = this.m_customName) !== null && _a !== void 0 ? _a : super.getCommandName();
    }
    // 更新本步骤内部进度（自动夹紧到 0..1）。
    setProgress(value) {
        if (!Number.isFinite(value)) {
            return;
        }
        this.m_progress = Math.max(0, Math.min(1, value));
    }
    // 更新本步骤状态文本。
    setStatusText(text) {
        this.m_statusText = text;
    }
    onStart(context) {
        CoreLog.log(LogCategory.Load, `[Core.Load] ${this.getCommandName()} start.`, this.m_statusText);
        this.onLoadStart(context);
    }
    onSucceeded() {
        this.m_progress = 1;
        CoreLog.log(LogCategory.Load, `[Core.Load] ${this.getCommandName()} succeeded.`);
        this.onLoadSucceeded();
    }
    onFailed(error) {
        CoreLog.warn(LogCategory.Load, `[Core.Load] ${this.getCommandName()} failed.`, error);
        this.onLoadFailed(error);
    }
    onCanceled() {
        CoreLog.log(LogCategory.Load, `[Core.Load] ${this.getCommandName()} canceled.`);
        this.onLoadCanceled();
    }
    // 派生类可覆盖的加载生命周期钩子。
    onLoadStart(_context) { }
    onLoadSucceeded() { }
    onLoadFailed(_error) { }
    onLoadCanceled() { }
}
// 将 Promise 异步任务包装为带权重与连续进度上报的 LoadCommand。
export class AsyncLoadCommand extends LoadCommand {
    constructor(m_task, options = {}) {
        var _a, _b;
        super((_a = options.weight) !== null && _a !== void 0 ? _a : 1, (_b = options.statusText) !== null && _b !== void 0 ? _b : "", options.name);
        this.m_task = m_task;
        this.m_completed = false;
        this.m_rejected = false;
        this.m_rejectionError = undefined;
        this.m_canceled = false;
    }
    onLoadStart(_context) {
        const report = (progress, statusText) => {
            if (this.m_canceled) {
                return;
            }
            this.setProgress(progress);
            if (statusText !== undefined) {
                this.setStatusText(statusText);
            }
        };
        void Promise.resolve()
            .then(() => this.m_task(report, () => this.m_canceled))
            .then(() => {
            if (!this.m_canceled) {
                this.setProgress(1);
                this.m_completed = true;
            }
        }, (error) => {
            if (!this.m_canceled) {
                this.m_rejected = true;
                this.m_rejectionError = error;
            }
        });
    }
    onTick(_context, _deltaTime) {
        if (this.m_rejected) {
            this.fail(this.m_rejectionError);
            return false;
        }
        return this.m_completed;
    }
    onLoadCanceled() {
        this.m_canceled = true;
    }
}
