export type SingletonClass<T> = {
    prototype: T;
    m_instance?: T;
};
export declare abstract class Singleton {
    protected constructor();
    static getInstance<T>(this: SingletonClass<T>): T;
    static getExistingInstance<T>(this: SingletonClass<T>): T | null;
    static clearInstance<T>(this: SingletonClass<T>, expected?: T): boolean;
}
