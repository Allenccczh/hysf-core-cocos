import { _decorator, AudioSource, Component, game, isValid } from "cc";
import type { AudioClip } from "cc";
import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import type { ResourceHandle } from "../resource/ResourceHandle.js";
import { ResourceManager } from "../resource/ResourceManager.js";

const { ccclass, property } = _decorator;

export interface PlaySoundOptions {
    /** 为 true 时，同一渲染帧内重复触发的相同音频地址会被合批抑制（防止连击爆音）。 */
    readonly oncePerFrame?: boolean;
    /** 相对当前 soundVolume 的额外音量倍率（范围 0..1，默认 1）。 */
    readonly volumeScale?: number;
}

export interface AudioInterruptionProvider {
    registerAudioInterruption?(onBegin: () => void, onEnd: () => void): void;
}

function clampUnit(value: number): number {
    if (!Number.isFinite(value)) {
        return 0;
    }
    return Math.max(0, Math.min(1, value));
}

function makeClipKey(bundle: string, path: string): string {
    return `${bundle}:${path}`;
}

// 2D 音频管理组件：双 AudioSource（BGM + SFX）、防竞态切歌、同帧合批、音量控制与停用自动释放资源句柄。
@ccclass("hysf.AudioManager")
export class AudioManager extends Component {
    private static m_instance: AudioManager | null = null;

    /** 是否在启用时自动补齐缺失的双 AudioSource（默认 true）。 */
    @property()
    public autoCreateMissingComponents = true;

    private m_musicSource: AudioSource | null = null;
    private m_soundSource: AudioSource | null = null;
    private readonly m_clipHandles = new Map<string, ResourceHandle<AudioClip>>();
    private readonly m_loadingClips = new Map<string, Promise<ResourceHandle<AudioClip> | null>>();
    private readonly m_oncePerFrameTracker = new Map<string, number>();

    private m_musicVolume = 1;
    private m_soundVolume = 1;
    private m_musicMuted = false;
    private m_soundMuted = false;

    private m_currentMusicKey = "";
    private m_currentMusicLoop = true;
    private m_musicPaused = false;
    private m_musicRequestId = 0;
    private m_sessionGeneration = 0;
    private m_isStarted = false;
    private m_isDuplicate = false;

    // 获取当前已启用的 AudioManager 实例；未就绪时抛出异常。
    public static getInstance(): AudioManager {
        if (!this.m_instance || !isValid(this.m_instance, true) || !this.m_instance.m_isStarted) {
            throw new Error("No active AudioManager instance is ready.");
        }
        return this.m_instance;
    }

    // 安全获取当前已启用的 AudioManager；未就绪时返回 null。
    public static tryGetInstance(): AudioManager | null {
        if (this.m_instance && isValid(this.m_instance, true) && this.m_instance.m_isStarted) {
            return this.m_instance;
        }
        return null;
    }

    public get isStarted(): boolean {
        return this.m_isStarted;
    }

    public get musicVolume(): number {
        return this.m_musicVolume;
    }

    public get soundVolume(): number {
        return this.m_soundVolume;
    }

    public get musicMuted(): boolean {
        return this.m_musicMuted;
    }

    public get soundMuted(): boolean {
        return this.m_soundMuted;
    }

    public get currentMusicKey(): string {
        return this.m_currentMusicKey;
    }

    public get isMusicPaused(): boolean {
        return this.m_musicPaused;
    }

    protected override onEnable(): void {
        if (AudioManager.m_instance && AudioManager.m_instance !== this && isValid(AudioManager.m_instance, true)) {
            this.m_isDuplicate = true;
            this.enabled = false;
            CoreLog.warn(LogCategory.Audio, "[Core.Audio] Duplicate AudioManager detected; disabling this instance.");
            return;
        }

        this.m_isDuplicate = false;
        this.ensureAudioSources();
        AudioManager.m_instance = this;
        this.m_sessionGeneration++;
        this.m_isStarted = true;
        this.applyVolumes();
        CoreLog.log(LogCategory.Audio, "[Core.Audio] AudioManager started.");
    }

    protected override onDisable(): void {
        if (this.m_isDuplicate) {
            return;
        }
        this.cleanupSession();
        if (AudioManager.m_instance === this) {
            AudioManager.m_instance = null;
        }
        CoreLog.log(LogCategory.Audio, "[Core.Audio] AudioManager disabled and resources released.");
    }

    protected override onDestroy(): void {
        if (!this.m_isDuplicate) {
            this.cleanupSession();
            if (AudioManager.m_instance === this) {
                AudioManager.m_instance = null;
            }
        }
    }

    // 预加载指定音频并缓存其 ResourceHandle（停用时自动释放）。
    public async preloadClipAsync(bundle: string, path: string): Promise<boolean> {
        if (!this.m_isStarted || !bundle.trim() || !path.trim()) {
            return false;
        }
        const handle = await this.getOrLoadClipAsync(bundle, path);
        return handle !== null;
    }

    // 播放背景音乐（带请求代际防竞态）；同曲且同循环设置已在播或暂停时保留当前进度。
    public async playMusicAsync(bundle: string, path: string, loop = true): Promise<boolean> {
        if (!this.m_isStarted || !this.m_musicSource || !bundle.trim() || !path.trim()) {
            return false;
        }

        const key = makeClipKey(bundle, path);
        const requestId = ++this.m_musicRequestId;
        const startSession = this.m_sessionGeneration;

        // 相同曲目且循环设置一致、当前仍持有该 Clip 时，保留进度不重启。
        if (this.m_currentMusicKey === key && this.m_currentMusicLoop === loop && this.m_musicSource.clip !== null) {
            return true;
        }

        const handle = await this.getOrLoadClipAsync(bundle, path);
        if (!handle) {
            return false;
        }

        if (!this.m_isStarted || this.m_sessionGeneration !== startSession || this.m_musicRequestId !== requestId || !this.m_musicSource) {
            CoreLog.log(LogCategory.Audio, `[Core.Audio] discarded stale music request: ${key}`);
            return false;
        }

        const clip = handle.asset;
        this.m_musicSource.stop();
        this.m_musicSource.clip = clip;
        this.m_musicSource.loop = loop;
        this.applyVolumes();
        this.m_currentMusicKey = key;
        this.m_currentMusicLoop = loop;
        this.m_musicPaused = false;
        if (!this.m_musicMuted) {
            this.m_musicSource.play();
        }
        CoreLog.log(LogCategory.Audio, `[Core.Audio] playMusic: ${key}, loop=${loop}`);
        return true;
    }

    // 暂停背景音乐并保留播放进度。
    public pauseMusic(): void {
        if (!this.m_isStarted || !this.m_musicSource || !this.m_musicSource.clip) {
            return;
        }
        this.m_musicSource.pause();
        this.m_musicPaused = true;
    }

    // 恢复已暂停的背景音乐。
    public resumeMusic(): void {
        if (!this.m_isStarted || !this.m_musicSource || !this.m_musicSource.clip) {
            return;
        }
        this.m_musicPaused = false;
        if (!this.m_musicMuted) {
            this.m_musicSource.play();
        }
    }

    // 停止背景音乐，并使尚未完成的异步切歌请求失效。
    public stopMusic(): void {
        this.m_musicRequestId++;
        if (this.m_musicSource) {
            this.m_musicSource.stop();
            this.m_musicSource.clip = null;
        }
        this.m_currentMusicKey = "";
        this.m_musicPaused = false;
    }

    // 播放 2D 叠加音效；支持 oncePerFrame 同帧合批防爆音。
    public async playSoundAsync(bundle: string, path: string, options: PlaySoundOptions = {}): Promise<boolean> {
        if (!this.m_isStarted || !this.m_soundSource || !bundle.trim() || !path.trim()) {
            return false;
        }

        const key = makeClipKey(bundle, path);
        const startSession = this.m_sessionGeneration;
        const handle = await this.getOrLoadClipAsync(bundle, path);
        if (!handle) {
            return false;
        }

        if (!this.m_isStarted || this.m_sessionGeneration !== startSession || !this.m_soundSource) {
            return false;
        }

        if (this.m_soundMuted || this.m_soundVolume <= 0) {
            return false;
        }

        if (options.oncePerFrame) {
            const currentFrame = game.totalFrames;
            if (this.m_oncePerFrameTracker.get(key) === currentFrame) {
                return false;
            }
            this.m_oncePerFrameTracker.set(key, currentFrame);
        }

        const scale = options.volumeScale !== undefined ? clampUnit(options.volumeScale) : 1;
        const effectiveScale = clampUnit(this.m_soundVolume * scale);
        if (effectiveScale <= 0) {
            return false;
        }

        this.m_soundSource.playOneShot(handle.asset, effectiveScale);
        return true;
    }

    // 设置音乐音量（0..1，自动夹紧；不自动持久化）。
    public setMusicVolume(volume: number): void {
        this.m_musicVolume = clampUnit(volume);
        this.applyVolumes();
    }

    // 设置音效音量（0..1，自动夹紧；不自动持久化）。
    public setSoundVolume(volume: number): void {
        this.m_soundVolume = clampUnit(volume);
        this.applyVolumes();
    }

    // 设置背景音乐静音状态（保留原始音量与当前曲目）。
    public setMusicMuted(muted: boolean): void {
        this.m_musicMuted = muted;
        this.applyVolumes();
        if (!this.m_musicSource || !this.m_musicSource.clip) {
            return;
        }
        if (muted) {
            this.m_musicSource.pause();
        } else if (!this.m_musicPaused) {
            this.m_musicSource.play();
        }
    }

    // 设置音效静音状态（保留原始音量）。
    public setSoundMuted(muted: boolean): void {
        this.m_soundMuted = muted;
        this.applyVolumes();
    }

    // 可选：从 LocalStorage 读取之前保存的音量与静音设置。
    public loadVolumeSettings(storagePrefix = "core_audio"): void {
        const musicVol = LocalStorage.getNumber(`${storagePrefix}_music_vol`);
        if (musicVol !== null) {
            this.m_musicVolume = clampUnit(musicVol);
        }
        const soundVol = LocalStorage.getNumber(`${storagePrefix}_sound_vol`);
        if (soundVol !== null) {
            this.m_soundVolume = clampUnit(soundVol);
        }
        const musicMuted = LocalStorage.getBool(`${storagePrefix}_music_muted`);
        if (musicMuted !== null) {
            this.m_musicMuted = musicMuted;
        }
        const soundMuted = LocalStorage.getBool(`${storagePrefix}_sound_muted`);
        if (soundMuted !== null) {
            this.m_soundMuted = soundMuted;
        }
        this.applyVolumes();
    }

    // 可选：将当前音量与静音设置保存到 LocalStorage。
    public saveVolumeSettings(storagePrefix = "core_audio"): void {
        LocalStorage.setNumber(`${storagePrefix}_music_vol`, this.m_musicVolume);
        LocalStorage.setNumber(`${storagePrefix}_sound_vol`, this.m_soundVolume);
        LocalStorage.setBool(`${storagePrefix}_music_muted`, this.m_musicMuted);
        LocalStorage.setBool(`${storagePrefix}_sound_muted`, this.m_soundMuted);
    }

    // 可选：绑定渠道音频中断回调（如微信小游戏来电／切后台中断），自动暂停并在结束时按需恢复音乐。
    public bindPlatformAudioInterruption(platform: AudioInterruptionProvider | null | undefined): boolean {
        if (!platform?.registerAudioInterruption) {
            return false;
        }
        let interruptedPlaying = false;
        platform.registerAudioInterruption(
            () => {
                if (!this.m_isStarted) {
                    return;
                }
                interruptedPlaying = Boolean(this.m_musicSource?.clip && !this.m_musicPaused && !this.m_musicMuted);
                if (interruptedPlaying) {
                    this.pauseMusic();
                }
            },
            () => {
                if (!this.m_isStarted) {
                    return;
                }
                if (interruptedPlaying) {
                    interruptedPlaying = false;
                    this.resumeMusic();
                }
            },
        );
        return true;
    }

    private ensureAudioSources(): void {
        const existing = this.node.getComponents(AudioSource);
        if (existing.length >= 2) {
            this.m_musicSource = existing[0];
            this.m_soundSource = existing[1];
        } else if (this.autoCreateMissingComponents) {
            this.m_musicSource = existing[0] ?? this.node.addComponent(AudioSource);
            this.m_soundSource = this.node.addComponent(AudioSource);
        } else {
            throw new Error(
                "AudioManager requires two AudioSource components on its node when autoCreateMissingComponents is false.",
            );
        }
        this.m_musicSource.playOnAwake = false;
        this.m_soundSource.playOnAwake = false;
    }

    private applyVolumes(): void {
        if (this.m_musicSource) {
            this.m_musicSource.volume = this.m_musicMuted ? 0 : this.m_musicVolume;
        }
        if (this.m_soundSource) {
            this.m_soundSource.volume = this.m_soundMuted ? 0 : this.m_soundVolume;
        }
    }

    private async getOrLoadClipAsync(bundle: string, path: string): Promise<ResourceHandle<AudioClip> | null> {
        const key = makeClipKey(bundle, path);
        const cached = this.m_clipHandles.get(key);
        if (cached && !cached.isReleased) {
            return cached;
        }

        const existingInFlight = this.m_loadingClips.get(key);
        if (existingInFlight) {
            return existingInFlight;
        }

        const startSession = this.m_sessionGeneration;
        let promise: Promise<ResourceHandle<AudioClip> | null> | undefined;
        promise = (async (): Promise<ResourceHandle<AudioClip> | null> => {
            try {
                const handle = await ResourceManager.getInstance().getAudioClipAsync(bundle, path);
                if (!this.m_isStarted || this.m_sessionGeneration !== startSession) {
                    handle.dispose();
                    return null;
                }
                this.m_clipHandles.set(key, handle);
                return handle;
            } catch (error) {
                CoreLog.warn(LogCategory.Audio, `[Core.Audio] Failed to load AudioClip: ${bundle}/${path}`, error);
                return null;
            } finally {
                if (this.m_loadingClips.get(key) === promise) {
                    this.m_loadingClips.delete(key);
                }
            }
        })();

        this.m_loadingClips.set(key, promise);
        return promise;
    }

    private cleanupSession(): void {
        this.m_isStarted = false;
        this.m_sessionGeneration++;
        this.m_musicRequestId++;

        if (this.m_musicSource) {
            this.m_musicSource.stop();
            this.m_musicSource.clip = null;
        }
        if (this.m_soundSource) {
            this.m_soundSource.stop();
        }
        this.m_currentMusicKey = "";
        this.m_musicPaused = false;
        this.m_oncePerFrameTracker.clear();
        this.m_loadingClips.clear();

        for (const handle of this.m_clipHandles.values()) {
            handle.dispose();
        }
        this.m_clipHandles.clear();
    }
}

// 仅供内部单元测试重置 AudioManager 静态引用，不从包根导出。
export function resetAudioManagerForTests(): void {
    const existing = AudioManager.tryGetInstance();
    if (existing) {
        (existing as unknown as { onDisable(): void }).onDisable();
    }
    (AudioManager as unknown as { m_instance: AudioManager | null }).m_instance = null;
}
