[返回包首页](<../README.md>)

# Audio：2D 背景音乐与音效管理

Audio 模块提供面向小游戏场景的 2D 音频组件 `AudioManager`（`@ccclass("hysf.AudioManager")`），基于同一节点上的双 `AudioSource`（BGM 源 + SFX 源）与 [ResourceManager](<Resource.md>) 句柄缓存工作，支持防竞态切歌、同帧音效合批（`oncePerFrame`）、音量／静音控制、可选本地持久化以及微信类音频中断联动。

本模块聚焦 **2D 音频**，不包含 3D 空间音效池与音频监听器跟随，也不依赖 `ModuleManager` 帧循环。

## 核心入口

| 入口 | 职责 |
| --- | --- |
| `AudioManager` | 2D 音频管理组件，通过 `getInstance()` / `tryGetInstance()` 访问当前已启用实例 |
| `PlaySoundOptions` | 音效播放选项：`oncePerFrame`（同帧合批）与 `volumeScale`（单次音量倍率 `0..1`） |
| `AudioInterruptionProvider` | 兼容 `PlatformWechat.registerAudioInterruption` 的音频中断能力接口 |

## 接入与前置条件

1. 在启动或常驻节点挂载一个 `AudioManager` 组件（如需跨场景持续播放，由业务宿主自行决定是否调用 `director.addPersistRootNode(node)`）。
2. 默认 `autoCreateMissingComponents = true`：启用时自动复用已有或补齐两个 `AudioSource`（均设 `playOnAwake = false`）；若关闭该开关，则须手动在同一节点挂载至少两个 `AudioSource`。
3. 若场景中意外出现第二个 `AudioManager`，新实例会输出 `LogCategory.Audio` 告警并自动禁用自身。
4. 音频诊断日志受 `LogCategory.Audio` 控制（默认开启，见[分类日志配置](<Log.md>)）。

## 最小示例

```typescript
import { AudioManager, PlatformManager } from "@hysf/core-cocos";

const audio = AudioManager.tryGetInstance();
if (audio) {
    // 可选：恢复上次保存的音量／静音设置
    audio.loadVolumeSettings();

    // 可选：绑定微信小游戏音频中断（来电／切后台自动暂停与恢复 BGM）
    audio.bindPlatformAudioInterruption(PlatformManager.getInstance().getPlatform());

    // 预热高频点击音效，再启动循环背景音乐
    await audio.preloadClipAsync("audio", "sfx/click");
    audio.setMusicVolume(0.6);
    await audio.playMusicAsync("audio", "bgm/main", true);

    // 同帧多次触发相同音效时自动合批，避免爆音
    await audio.playSoundAsync("audio", "sfx/coin", { oncePerFrame: true, volumeScale: 0.8 });

    // 修改设置后按需保存
    audio.saveVolumeSettings();
}
```

## 生命周期与行为约定

- **防竞态切歌**：每次 `playMusicAsync` 递增请求编号；异步加载完成后仅当该请求仍是最新请求且组件仍处于同一启用周期内才会提交播放，迟到的旧请求直接丢弃并返回 `false`。
- **同曲不重启**：若目标 `bundle:path` 与 `loop` 和当前音乐完全一致且仍在播放或暂停态，`playMusicAsync` 直接保留当前进度并返回 `true`。
- **同帧合批（`oncePerFrame`）**：在 `AudioClip` 加载完成准备实际播放时按 `game.totalFrames` 判定，同一帧内重复的相同 `bundle:path` 音效仅播放一次，后续调用返回 `false`。
- **静音与音量**：`setMusicVolume` / `setSoundVolume` 自动夹紧到 `[0, 1]`，且**不自动写入本地存储**；静音开关独立保存，取消静音后自动恢复原音量与音乐状态。
- **句柄自动释放**：`onDisable()` / `onDestroy()` 会立即停止播放、使在途请求失效，并统一 `dispose()` 全部缓存的 `ResourceHandle<AudioClip>`。全局关闭时请先停用 `AudioManager`，再释放 `ResourceManager`。

## 边界与限制

- `playMusicAsync` / `playSoundAsync` 返回 `true` 表示播放命令已成功提交给 `AudioSource`，不代表音频已播放完毕，也不保证宿主设备处于未静音状态。
- `AudioClip` 加载失败不会永久锁死缓存，后续再次调用会重新尝试加载（适配小游戏弱网或分包场景）。
- 不提供 3D 空间衰减或位置发声；如后续项目需要空间音效，可在业务层单独扩展。
