import { Command } from "../common/Commands/Command.js";
import type { CommandContext } from "../common/Commands/CommandContext.js";
export declare class SwitchSceneCommand extends Command {
    private readonly m_sceneName;
    private readonly m_bundleName?;
    private m_completed;
    private m_rejected;
    private m_rejectionError;
    private m_canceled;
    constructor(m_sceneName: string, m_bundleName?: string | undefined);
    protected onStart(_context: CommandContext): void;
    protected onTick(_context: CommandContext, _deltaTime: number): boolean;
    protected onCanceled(): void;
}
