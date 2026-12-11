import { Singleton } from "../Singletons/Singleton.js";
export interface IModule {
    start(): void;
    tick(deltaTime: number): void;
    stop(): void;
}
export type ModuleConstructor<T extends IModule> = abstract new (...args: never[]) => T;
export declare class ModuleManager extends Singleton {
    private readonly m_registered;
    private readonly m_started;
    private readonly m_pendingStart;
    private m_isStarted;
    protected constructor();
    get isStarted(): boolean;
    registerModule(module: IModule): void;
    start(): void;
    tick(deltaTime: number): void;
    stop(): void;
    getModule<T extends IModule>(ctor: ModuleConstructor<T>): T | null;
    getRequiredModule<T extends IModule>(ctor: ModuleConstructor<T>): T;
    getModules(): readonly IModule[];
    private rollbackStartedModules;
    private stopStartedModules;
}
export declare abstract class Module extends Singleton implements IModule {
    protected constructor();
    abstract start(): void;
    abstract tick(deltaTime: number): void;
    abstract stop(): void;
}
export declare function resetModuleManagerForTests(): void;
