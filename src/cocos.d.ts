// Creator 在项目运行时提供 cc。这里仅声明库编译所用的真实 Cocos Creator 3.8.8 公共接口。
declare module "cc" {
    export namespace _decorator {
        export function ccclass(name?: string): ClassDecorator;
        export function property(options?: unknown): PropertyDecorator;
        export function property(target: object, propertyKey: string | symbol, descriptor?: PropertyDescriptor): void;
    }

    export const sys: {
        readonly platform: string;
        readonly os: string;
        readonly localStorage?: {
            getItem(key: string): string | null;
            setItem(key: string, value: string): void;
            removeItem(key: string): void;
        };
        getSafeAreaRect(symmetric?: boolean): {
            readonly x: number;
            readonly y: number;
            readonly width: number;
            readonly height: number;
        };
    };

    export const game: {
        frameRate: number;
        readonly totalFrames: number;
    };

    export const view: {
        getVisibleSize(): {
            readonly width: number;
            readonly height: number;
        };
    };

    export class CCObject {
        readonly isValid: boolean;
        destroy(): boolean;
    }

    export class Component extends CCObject {
        node: Node;
        enabled: boolean;
        readonly enabledInHierarchy: boolean;
        addComponent<T extends Component>(classConstructor: Constructor<T>): T | null;
        getComponent<T extends Component>(classConstructor: Constructor<T> | (abstract new (...args: any[]) => T)): T | null;
        getComponents<T extends Component>(classConstructor: Constructor<T> | (abstract new (...args: any[]) => T)): T[];
        protected onLoad?(): void;
        protected onEnable?(): void;
        protected onDisable?(): void;
        protected onDestroy?(): void;
        protected update?(dt: number): void;
    }

    export class AudioSource extends Component {
        clip: AudioClip | null;
        loop: boolean;
        playOnAwake: boolean;
        volume: number;
        readonly playing: boolean;
        play(): void;
        pause(): void;
        stop(): void;
        playOneShot(clip: AudioClip, volumeScale?: number): void;
    }

    export class Widget extends Component {
        target: Node | null;
        isAlignTop: boolean;
        isAlignBottom: boolean;
        isAlignLeft: boolean;
        isAlignRight: boolean;
        isAbsoluteTop: boolean;
        isAbsoluteBottom: boolean;
        isAbsoluteLeft: boolean;
        isAbsoluteRight: boolean;
        top: number;
        bottom: number;
        left: number;
        right: number;
        updateAlignment(): void;
    }

    export class UITransform extends Component {
        width: number;
        height: number;
    }

    export class Asset extends CCObject {
        addRef(): Asset;
        decRef(autoRelease?: boolean): Asset;
    }

    export class Node extends CCObject {
        name: string;
        active: boolean;
        parent: Node | null;
        readonly children: Node[];
        readonly components: ReadonlyArray<Component>;
        addChild(child: Node): void;
        removeFromParent(): void;
        setSiblingIndex(index: number): void;
        addComponent<T extends Component>(classConstructor: Constructor<T>): T;
        getComponent<T extends Component>(classConstructor: Constructor<T> | (abstract new (...args: any[]) => T)): T | null;
        getComponents<T extends Component>(classConstructor: Constructor<T> | (abstract new (...args: any[]) => T)): T[];
    }

    export class Scene extends Node {}

    export class Prefab extends Asset {}

    export class ImageAsset extends Asset {}

    export class Texture2D extends Asset {
        image: ImageAsset | null;
    }

    export class SpriteFrame extends Asset {
        texture: Texture2D | null;
    }

    export class SpriteAtlas extends Asset {
        getSpriteFrame(name: string): SpriteFrame | null;
    }

    export class AnimationClip extends Asset {}

    export class AudioClip extends Asset {}

    export class Material extends Asset {}

    export type Constructor<T = unknown> = new (...args: any[]) => T;

    export namespace AssetManager {
        export interface Bundle {
            readonly name: string;
            load<T extends Asset>(
                paths: string,
                type: Constructor<T>,
                onComplete: (err: Error | null, data: T) => void,
            ): void;
            preload<T extends Asset>(
                paths: string,
                type: Constructor<T>,
                onComplete: (err: Error | null) => void,
            ): void;
            release(path: string, type?: Constructor<Asset> | null): void;
            loadScene(sceneName: string, onComplete: (err: Error | null, sceneAsset: unknown) => void): void;
            preloadScene(sceneName: string, onComplete: (err: Error | null) => void): void;
        }
    }

    export const assetManager: {
        getBundle(name: string): AssetManager.Bundle | null;
        loadBundle(nameOrUrl: string, onComplete: (err: Error | null, bundle: AssetManager.Bundle) => void): void;
        loadRemote<T extends Asset>(
            url: string,
            options: Record<string, unknown>,
            onComplete: (err: Error | null, asset: T) => void,
        ): void;
    };

    export const director: {
        getScene(): Scene | null;
        loadScene(sceneName: string, onLaunched?: (err: Error | null, scene?: Scene) => void): boolean;
        preloadScene(
            sceneName: string,
            onProgress?: (completedCount: number, totalCount: number, item: unknown) => void,
            onLoaded?: (err: Error | null) => void,
        ): void;
        addPersistRootNode(node: Node): void;
        removePersistRootNode(node: Node): void;
    };

    export function instantiate(prefab: Prefab): Node;
    export function isValid(value: unknown, strictMode?: boolean): boolean;
}
