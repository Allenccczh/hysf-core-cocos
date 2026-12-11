import { Command } from "../common/Commands/Command.js";
import { ResourceManager } from "./ResourceManager.js";
// 通过 ResourceManager 执行一次 Single 场景切换的帧驱动命令（继承自普通 Command，不自动登记加载权重）。
export class SwitchSceneCommand extends Command {
    constructor(m_sceneName, m_bundleName) {
        super();
        this.m_sceneName = m_sceneName;
        this.m_bundleName = m_bundleName;
        this.m_completed = false;
        this.m_rejected = false;
        this.m_rejectionError = undefined;
        this.m_canceled = false;
    }
    onStart(_context) {
        void ResourceManager.getInstance()
            .loadSceneAsync(this.m_sceneName, this.m_bundleName)
            .then(() => {
            if (!this.m_canceled) {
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
    onCanceled() {
        this.m_canceled = true;
    }
}
