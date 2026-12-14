import type { LogCategory } from "../log/LogCategory.js";
import { AsyncLoadCommand } from "./LoadCommand.js";
export declare abstract class ResultLoadCommand<T> extends AsyncLoadCommand {
    private readonly m_category;
    private readonly m_name;
    private readonly m_label;
    private m_result?;
    protected constructor(m_category: LogCategory, m_name: string, m_label: string, weight: number, task: (isCanceled: () => boolean) => Promise<T>);
    get result(): T | undefined;
    protected onLoadSucceeded(): void;
    protected onLoadFailed(error: unknown): void;
    protected onLoadCanceled(): void;
}
