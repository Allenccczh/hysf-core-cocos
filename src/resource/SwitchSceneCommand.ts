import { Command } from "../common/Commands/Command.js";
import type { CommandContext } from "../common/Commands/CommandContext.js";
import { ResourceManager } from "./ResourceManager.js";

// 通过 ResourceManager 执行一次 Single 场景切换的帧驱动命令（继承自普通 Command，不自动登记加载权重）。
export class SwitchSceneCommand extends Command {
    private m_completed = false;
    private m_rejected = false;
    private m_rejectionError: unknown = undefined;
    private m_canceled = false;

    public constructor(
        private readonly m_sceneName: string,
        private readonly m_bundleName?: string,
    ) {
        super();
    }

    protected override onStart(_context: CommandContext): void {
        void ResourceManager.getInstance()
            .loadSceneAsync(this.m_sceneName, this.m_bundleName)
            .then(
                () => {
                    if (!this.m_canceled) {
                        this.m_completed = true;
                    }
                },
                (error) => {
                    if (!this.m_canceled) {
                        this.m_rejected = true;
                        this.m_rejectionError = error;
                    }
                },
            );
    }

    protected override onTick(_context: CommandContext, _deltaTime: number): boolean {
        if (this.m_rejected) {
            this.fail(this.m_rejectionError);
            return false;
        }
        return this.m_completed;
    }

    protected override onCanceled(): void {
        this.m_canceled = true;
    }
}
