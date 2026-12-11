import { Component } from "cc";
export interface PlaySoundOptions {
    /** 为 true 时，同一渲染帧内重复触发的相同音频地址会被合批抑制（防止连击爆音）。 */
    readonly oncePerFrame?: boolean;
    /** 相对当前 soundVolume 的额外音量倍率（范围 0..1，默认 1）。 */
    readonly volumeScale?: number;
}
export interface AudioInterruptionProvider {
    registerAudioInterruption?(onBegin: () => void, onEnd: () => void): void;
}
export declare class AudioManager extends Component {
    private static m_instance;
    /** 是否在启用时自动补齐缺失的双 AudioSource（默认 true）。 */
    autoCreateMissingComponents: boolean;
    private m_musicSource;
    private m_soundSource;
    private readonly m_clipHandles;
    private readonly m_loadingClips;
    private readonly m_oncePerFrameTracker;
    private m_musicVolume;
    private m_soundVolume;
    private m_musicMuted;
    private m_soundMuted;
    private m_currentMusicKey;
    private m_currentMusicLoop;
    private m_musicPaused;
    private m_musicRequestId;
    private m_sessionGeneration;
    private m_isStarted;
    private m_isDuplicate;
    static getInstance(): AudioManager;
    static tryGetInstance(): AudioManager | null;
    get isStarted(): boolean;
    get musicVolume(): number;
    get soundVolume(): number;
    get musicMuted(): boolean;
    get soundMuted(): boolean;
    get currentMusicKey(): string;
    get isMusicPaused(): boolean;
    protected onEnable(): void;
    protected onDisable(): void;
    protected onDestroy(): void;
    preloadClipAsync(bundle: string, path: string): Promise<boolean>;
    playMusicAsync(bundle: string, path: string, loop?: boolean): Promise<boolean>;
    pauseMusic(): void;
    resumeMusic(): void;
    stopMusic(): void;
    playSoundAsync(bundle: string, path: string, options?: PlaySoundOptions): Promise<boolean>;
    setMusicVolume(volume: number): void;
    setSoundVolume(volume: number): void;
    setMusicMuted(muted: boolean): void;
    setSoundMuted(muted: boolean): void;
    loadVolumeSettings(storagePrefix?: string): void;
    saveVolumeSettings(storagePrefix?: string): void;
    bindPlatformAudioInterruption(platform: AudioInterruptionProvider | null | undefined): boolean;
    private ensureAudioSources;
    private applyVolumes;
    private getOrLoadClipAsync;
    private cleanupSession;
}
export declare function resetAudioManagerForTests(): void;
