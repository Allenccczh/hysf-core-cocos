import type { RequestSignal } from "../net/RequestSignal.js";
export interface CloudSession {
    readonly playerID: number;
    readonly signal: RequestSignal;
}
export declare class CloudUploadQueue<T extends object> {
    private readonly m_session;
    private readonly m_path;
    private readonly m_canSend;
    private readonly m_confirm;
    private readonly m_pending;
    constructor(m_session: CloudSession, m_path: string, m_canSend: (request: T) => boolean, m_confirm: (request: T) => void);
    enqueue(request: T): void;
    private drainAsync;
}
