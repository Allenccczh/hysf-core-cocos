import type { EventUnsubscribe } from "../common/Events/EventBus.js";
import { Singleton } from "../common/Singletons/Singleton.js";
export declare class StageControl extends Singleton {
    private readonly m_events;
    private m_progress;
    private m_cloudProgress;
    private m_session?;
    private m_uploads?;
    private m_overLimit;
    protected constructor();
    getProgress(): number;
    getCloudProgress(): number | null;
    onCloudProgressAvailable(listener: () => void): EventUnsubscribe;
    setProgress(progress: number): void;
    canRestore(): boolean;
    restoreCloudProgress(): boolean;
    private enqueueProgress;
    private canSend;
}
