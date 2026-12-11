var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var AudioManager_1;
import { _decorator, AudioSource, Component, game, isValid } from "cc";
import { LocalStorage } from "../common/Storage/LocalStorage.js";
import { CoreLog } from "../log/CoreLog.js";
import { LogCategory } from "../log/LogCategory.js";
import { ResourceManager } from "../resource/ResourceManager.js";
const { ccclass, property } = _decorator;
function clampUnit(value) {
    if (!Number.isFinite(value)) {
        return 0;
    }
    return Math.max(0, Math.min(1, value));
}
function makeClipKey(bundle, path) {
    return `${bundle}:${path}`;
}
// 2D 音频管理组件：双 AudioSource（BGM + SFX）、防竞态切歌、同帧合批、音量控制与停用自动释放资源句柄。
let AudioManager = AudioManager_1 = class AudioManager extends Component {
    constructor() {
        super(...arguments);
        /** 是否在启用时自动补齐缺失的双 AudioSource（默认 true）。 */
        this.autoCreateMissingComponents = true;
        this.m_musicSource = null;
        this.m_soundSource = null;
        this.m_clipHandles = new Map();
        this.m_loadingClips = new Map();
        this.m_oncePerFrameTracker = new Map();
        this.m_musicVolume = 1;
        this.m_soundVolume = 1;
        this.m_musicMuted = false;
        this.m_soundMuted = false;
        this.m_currentMusicKey = "";
        this.m_currentMusicLoop = true;
        this.m_musicPaused = false;
        this.m_musicRequestId = 0;
        this.m_sessionGeneration = 0;
        this.m_isStarted = false;
        this.m_isDuplicate = false;
    }
    // 获取当前已启用的 AudioManager 实例；未就绪时抛出异常。
    static getInstance() {
        if (!this.m_instance || !isValid(this.m_instance, true) || !this.m_instance.m_isStarted) {
            throw new Error("No active AudioManager instance is ready.");
        }
        return this.m_instance;
    }
    // 安全获取当前已启用的 AudioManager；未就绪时返回 null。
    static tryGetInstance() {
        if (this.m_instance && isValid(this.m_instance, true) && this.m_instance.m_isStarted) {
            return this.m_instance;
        }
        return null;
    }
    get isStarted() {
        return this.m_isStarted;
    }
    get musicVolume() {
        return this.m_musicVolume;
    }
    get soundVolume() {
        return this.m_soundVolume;
    }
    get musicMuted() {
        return this.m_musicMuted;
    }
    get soundMuted() {
        return this.m_soundMuted;
    }
    get currentMusicKey() {
        return this.m_currentMusicKey;
    }
    get isMusicPaused() {
        return this.m_musicPaused;
    }
    onEnable() {
        if (AudioManager_1.m_instance && AudioManager_1.m_instance !== this && isValid(AudioManager_1.m_instance, true)) {
            this.m_isDuplicate = true;
            this.enabled = false;
            CoreLog.warn(LogCategory.Audio, "[Core.Audio] Duplicate AudioManager detected; disabling this instance.");
            return;
        }
        this.m_isDuplicate = false;
        this.ensureAudioSources();
        AudioManager_1.m_instance = this;
        this.m_sessionGeneration++;
        this.m_isStarted = true;
        this.applyVolumes();
        CoreLog.log(LogCategory.Audio, "[Core.Audio] AudioManager started.");
    }
    onDisable() {
        if (this.m_isDuplicate) {
            return;
        }
        this.cleanupSession();
        if (AudioManager_1.m_instance === this) {
            AudioManager_1.m_instance = null;
        }
        CoreLog.log(LogCategory.Audio, "[Core.Audio] AudioManager disabled and resources released.");
    }
    onDestroy() {
        if (!this.m_isDuplicate) {
            this.cleanupSession();
            if (AudioManager_1.m_instance === this) {
                AudioManager_1.m_instance = null;
            }
        }
    }
    // 预加载指定音频并缓存其 ResourceHandle（停用时自动释放）。
    preloadClipAsync(bundle, path) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.m_isStarted || !bundle.trim() || !path.trim()) {
                return false;
            }
            const handle = yield this.getOrLoadClipAsync(bundle, path);
            return handle !== null;
        });
    }
    // 播放背景音乐（带请求代际防竞态）；同曲且同循环设置已在播或暂停时保留当前进度。
    playMusicAsync(bundle_1, path_1) {
        return __awaiter(this, arguments, void 0, function* (bundle, path, loop = true) {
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
            const handle = yield this.getOrLoadClipAsync(bundle, path);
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
        });
    }
    // 暂停背景音乐并保留播放进度。
    pauseMusic() {
        if (!this.m_isStarted || !this.m_musicSource || !this.m_musicSource.clip) {
            return;
        }
        this.m_musicSource.pause();
        this.m_musicPaused = true;
    }
    // 恢复已暂停的背景音乐。
    resumeMusic() {
        if (!this.m_isStarted || !this.m_musicSource || !this.m_musicSource.clip) {
            return;
        }
        this.m_musicPaused = false;
        if (!this.m_musicMuted) {
            this.m_musicSource.play();
        }
    }
    // 停止背景音乐，并使尚未完成的异步切歌请求失效。
    stopMusic() {
        this.m_musicRequestId++;
        if (this.m_musicSource) {
            this.m_musicSource.stop();
            this.m_musicSource.clip = null;
        }
        this.m_currentMusicKey = "";
        this.m_musicPaused = false;
    }
    // 播放 2D 叠加音效；支持 oncePerFrame 同帧合批防爆音。
    playSoundAsync(bundle_1, path_1) {
        return __awaiter(this, arguments, void 0, function* (bundle, path, options = {}) {
            if (!this.m_isStarted || !this.m_soundSource || !bundle.trim() || !path.trim()) {
                return false;
            }
            const key = makeClipKey(bundle, path);
            const startSession = this.m_sessionGeneration;
            const handle = yield this.getOrLoadClipAsync(bundle, path);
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
        });
    }
    // 设置音乐音量（0..1，自动夹紧；不自动持久化）。
    setMusicVolume(volume) {
        this.m_musicVolume = clampUnit(volume);
        this.applyVolumes();
    }
    // 设置音效音量（0..1，自动夹紧；不自动持久化）。
    setSoundVolume(volume) {
        this.m_soundVolume = clampUnit(volume);
        this.applyVolumes();
    }
    // 设置背景音乐静音状态（保留原始音量与当前曲目）。
    setMusicMuted(muted) {
        this.m_musicMuted = muted;
        this.applyVolumes();
        if (!this.m_musicSource || !this.m_musicSource.clip) {
            return;
        }
        if (muted) {
            this.m_musicSource.pause();
        }
        else if (!this.m_musicPaused) {
            this.m_musicSource.play();
        }
    }
    // 设置音效静音状态（保留原始音量）。
    setSoundMuted(muted) {
        this.m_soundMuted = muted;
        this.applyVolumes();
    }
    // 可选：从 LocalStorage 读取之前保存的音量与静音设置。
    loadVolumeSettings(storagePrefix = "core_audio") {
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
    saveVolumeSettings(storagePrefix = "core_audio") {
        LocalStorage.setNumber(`${storagePrefix}_music_vol`, this.m_musicVolume);
        LocalStorage.setNumber(`${storagePrefix}_sound_vol`, this.m_soundVolume);
        LocalStorage.setBool(`${storagePrefix}_music_muted`, this.m_musicMuted);
        LocalStorage.setBool(`${storagePrefix}_sound_muted`, this.m_soundMuted);
    }
    // 可选：绑定渠道音频中断回调（如微信小游戏来电／切后台中断），自动暂停并在结束时按需恢复音乐。
    bindPlatformAudioInterruption(platform) {
        if (!(platform === null || platform === void 0 ? void 0 : platform.registerAudioInterruption)) {
            return false;
        }
        let interruptedPlaying = false;
        platform.registerAudioInterruption(() => {
            var _a;
            if (!this.m_isStarted) {
                return;
            }
            interruptedPlaying = Boolean(((_a = this.m_musicSource) === null || _a === void 0 ? void 0 : _a.clip) && !this.m_musicPaused && !this.m_musicMuted);
            if (interruptedPlaying) {
                this.pauseMusic();
            }
        }, () => {
            if (!this.m_isStarted) {
                return;
            }
            if (interruptedPlaying) {
                interruptedPlaying = false;
                this.resumeMusic();
            }
        });
        return true;
    }
    ensureAudioSources() {
        var _a;
        const existing = this.node.getComponents(AudioSource);
        if (existing.length >= 2) {
            this.m_musicSource = existing[0];
            this.m_soundSource = existing[1];
        }
        else if (this.autoCreateMissingComponents) {
            this.m_musicSource = (_a = existing[0]) !== null && _a !== void 0 ? _a : this.node.addComponent(AudioSource);
            this.m_soundSource = this.node.addComponent(AudioSource);
        }
        else {
            throw new Error("AudioManager requires two AudioSource components on its node when autoCreateMissingComponents is false.");
        }
        this.m_musicSource.playOnAwake = false;
        this.m_soundSource.playOnAwake = false;
    }
    applyVolumes() {
        if (this.m_musicSource) {
            this.m_musicSource.volume = this.m_musicMuted ? 0 : this.m_musicVolume;
        }
        if (this.m_soundSource) {
            this.m_soundSource.volume = this.m_soundMuted ? 0 : this.m_soundVolume;
        }
    }
    getOrLoadClipAsync(bundle, path) {
        return __awaiter(this, void 0, void 0, function* () {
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
            let promise;
            promise = (() => __awaiter(this, void 0, void 0, function* () {
                try {
                    const handle = yield ResourceManager.getInstance().getAudioClipAsync(bundle, path);
                    if (!this.m_isStarted || this.m_sessionGeneration !== startSession) {
                        handle.dispose();
                        return null;
                    }
                    this.m_clipHandles.set(key, handle);
                    return handle;
                }
                catch (error) {
                    CoreLog.warn(LogCategory.Audio, `[Core.Audio] Failed to load AudioClip: ${bundle}/${path}`, error);
                    return null;
                }
                finally {
                    if (this.m_loadingClips.get(key) === promise) {
                        this.m_loadingClips.delete(key);
                    }
                }
            }))();
            this.m_loadingClips.set(key, promise);
            return promise;
        });
    }
    cleanupSession() {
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
};
AudioManager.m_instance = null;
__decorate([
    property()
], AudioManager.prototype, "autoCreateMissingComponents", void 0);
AudioManager = AudioManager_1 = __decorate([
    ccclass("hysf.AudioManager")
], AudioManager);
export { AudioManager };
// 仅供内部单元测试重置 AudioManager 静态引用，不从包根导出。
export function resetAudioManagerForTests() {
    const existing = AudioManager.tryGetInstance();
    if (existing) {
        existing.onDisable();
    }
    AudioManager.m_instance = null;
}
