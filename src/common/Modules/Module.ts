import { Singleton } from "../Singletons/Singleton.js";

export interface IModule {
    start(): void;
    tick(deltaTime: number): void;
    stop(): void;
}

export type ModuleConstructor<T extends IModule> = abstract new (...args: never[]) => T;

// 统一管理长期运行模块的启动、逐帧推进与反序停止。
export class ModuleManager extends Singleton {
    private readonly m_registered: IModule[] = [];
    private readonly m_started: IModule[] = [];
    private readonly m_pendingStart: IModule[] = [];
    private m_isStarted = false;

    protected constructor() {
        super();
    }

    // 查询管理器是否处于已启动状态。
    public get isStarted(): boolean {
        return this.m_isStarted;
    }

    // 登记模块；若管理器已启动则推迟到下一次 tick 开头启动。
    public registerModule(module: IModule): void {
        if (this.m_registered.includes(module)) {
            return;
        }
        this.m_registered.push(module);
        if (this.m_isStarted) {
            this.m_pendingStart.push(module);
        }
    }

    // 按登记顺序启动所有已有模块；任一模块启动失败时自动反序停止已启动模块。
    public start(): void {
        if (this.m_isStarted) {
            return;
        }

        const toStart = [...this.m_registered];
        this.m_pendingStart.length = 0;
        this.m_isStarted = true;

        try {
            for (const module of toStart) {
                module.start();
                this.m_started.push(module);
            }
        } catch (error) {
            this.rollbackStartedModules();
            throw error;
        }
    }

    // 先启动上一阶段迟登记的模块，再按启动顺序逐帧推进所有已启动模块。
    public tick(deltaTime: number): void {
        if (!this.m_isStarted) {
            throw new Error("ModuleManager must be started before tick().");
        }

        if (this.m_pendingStart.length > 0) {
            const lateModules = this.m_pendingStart.splice(0, this.m_pendingStart.length);
            try {
                for (const module of lateModules) {
                    module.start();
                    this.m_started.push(module);
                }
            } catch (error) {
                this.rollbackStartedModules();
                throw error;
            }
        }

        const snapshot = [...this.m_started];
        for (const module of snapshot) {
            module.tick(deltaTime);
        }
    }

    // 反序停止全部已成功启动的模块；未启动的待处理模块不接收 stop()。
    public stop(): void {
        if (!this.m_isStarted) {
            return;
        }

        this.m_isStarted = false;
        this.m_pendingStart.length = 0;
        const errors = this.stopStartedModules();
        if (errors.length === 1) {
            throw errors[0];
        }
        if (errors.length > 1) {
            throw new Error(`Multiple errors occurred while stopping modules: ${errors.map((e) => String(e)).join("; ")}`);
        }
    }

    // 按精确具体类型查询已登记模块，不触发创建。
    public getModule<T extends IModule>(ctor: ModuleConstructor<T>): T | null {
        for (const module of this.m_registered) {
            if (module.constructor === ctor) {
                return module as T;
            }
        }
        return null;
    }

    // 按精确具体类型查询已登记模块；不存在时抛异常。
    public getRequiredModule<T extends IModule>(ctor: ModuleConstructor<T>): T {
        const module = this.getModule(ctor);
        if (!module) {
            throw new Error(`Module is not registered: ${ctor.name}.`);
        }
        return module;
    }

    // 返回已登记模块的只读快照。
    public getModules(): readonly IModule[] {
        return [...this.m_registered];
    }

    private rollbackStartedModules(): void {
        this.m_isStarted = false;
        this.m_pendingStart.length = 0;
        this.stopStartedModules();
    }

    private stopStartedModules(): unknown[] {
        const errors: unknown[] = [];
        const toStop = this.m_started.splice(0, this.m_started.length);
        for (let i = toStop.length - 1; i >= 0; i--) {
            try {
                toStop[i].stop();
            } catch (error) {
                errors.push(error);
            }
        }
        return errors;
    }
}

// 生产模块基类，构造时自动登记到全局 ModuleManager。
export abstract class Module extends Singleton implements IModule {
    protected constructor() {
        super();
        ModuleManager.getInstance().registerModule(this);
    }

    public abstract start(): void;
    public abstract tick(deltaTime: number): void;
    public abstract stop(): void;
}

// 仅供内部单元测试重置模块管理器状态，不从包根导出。
export function resetModuleManagerForTests(): void {
    const existing = ModuleManager.getExistingInstance();
    if (existing?.isStarted) {
        try {
            existing.stop();
        } catch {
            // 测试重置期间忽略清理异常。
        }
    }
    ModuleManager.clearInstance();
}
