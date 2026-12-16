import { EventBus } from "../common/Events/EventBus.js";
import type { EventUnsubscribe } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { isInt32 } from "../net/HttpJsonRequester.js";
import { CloudUploadQueue } from "../save/CloudUploadQueue.js";
import type { CloudSession } from "../save/CloudUploadQueue.js";

const STORAGE_KEY = "hysf.stage.progress.v1";
const MAX_STAGE_GAP = 50;

// 保存从 1 开始的主线解锁序号。云端领先时由业务选择恢复时机。
export class StageControl extends Singleton {
    private readonly m_events = new EventBus<{ available: void }>();
    private m_progress: number;
    private m_cloudProgress = 0;
    private m_session?: CloudSession;
    private m_uploads?: CloudUploadQueue<{ stage: number }>;
    private m_overLimit = false;

    // 恢复当前设备的解锁进度。
    protected constructor() {
        super();
        const saved = LocalStorage.getInt(STORAGE_KEY);
        this.m_progress = isInt32(saved) && saved > 0 ? saved : 1;
    }

    // 读取本地已解锁的序号。
    public getProgress(): number {
        return this.m_progress;
    }

    // 读取当前会话最近确认的云端进度。
    public getCloudProgress(): number | null {
        return this.m_session && !this.m_session.signal.aborted ? this.m_cloudProgress : null;
    }

    // 订阅首次合并时的云端领先通知。
    public onCloudProgressAvailable(listener: () => void): EventUnsubscribe {
        return this.m_events.subscribe("available", listener);
    }

    // 仅保存更高的序号，先落地再排队。
    public setProgress(progress: number): void {
        if (!isInt32(progress) || progress < 1) throw new RangeError("关卡序号必须是 Int32 正整数。");
        if (progress <= this.m_progress) return;
        LocalStorage.setInt(STORAGE_KEY, progress);
        this.m_progress = progress;
        this.enqueueProgress();
    }

    // 允许错过通知的业务稍后检查进度差。
    public canRestore(): boolean {
        return (this.getCloudProgress() ?? 0) > this.m_progress;
    }

    // 仅云端仍领先时恢复，不回传相同进度。
    public restoreCloudProgress(): boolean {
        if (!this.canRestore()) return false;
        this.setProgress(this.m_cloudProgress);
        return true;
    }

    /** @internal 将登录快照绑定到新队列，重新开启时保留已确认进度。 */
    public applyLogin(progress: number, session: CloudSession, resume: boolean): void {
        this.m_session = session;
        if (!resume) this.m_cloudProgress = progress;
        this.m_overLimit = false;
        this.m_uploads = new CloudUploadQueue(session, "/sc_stage/updateStage",
            request => this.canSend(request.stage),
            request => {
                this.m_cloudProgress = request.stage;
                CoreLog.log(LogCategory.Stage, `[StageControl] 关卡进度上传成功，stage=${request.stage}。`);
            });
        if (!this.canRestore()) {
            this.enqueueProgress();
        } else if (!resume) {
            try {
                this.m_events.publish("available");
            } catch (error) {
                CoreLog.error(LogCategory.Stage, "[StageControl] 云端进度通知失败。", error);
            }
        }
    }

    // 落后或追平云端时不排队。
    private enqueueProgress(): void {
        const cloud = this.getCloudProgress();
        if (cloud !== null && this.m_progress > cloud) this.m_uploads?.enqueue({ stage: this.m_progress });
    }

    // 等上一项确认后再检查本次进度差。
    private canSend(stage: number): boolean {
        if (stage <= this.m_cloudProgress) return false;
        if (stage - this.m_cloudProgress <= MAX_STAGE_GAP) return true;
        if (!this.m_overLimit) {
            CoreLog.warn(LogCategory.Stage, `关卡进度从 ${this.m_cloudProgress} 到 ${stage} 超过 50，暂不补传。`);
            this.m_overLimit = true;
        }
        return false;
    }
}
