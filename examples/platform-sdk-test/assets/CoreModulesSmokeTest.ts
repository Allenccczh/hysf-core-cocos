import { _decorator, Node, sys, view } from "cc";
import {
    AsyncLoadCommand,
    AudioManager,
    CommandScheduler,
    CoreLog,
    EventBus,
    LoadPipeline,
    LoadProgressTracker,
    LogCategory,
    LogConfig,
    ModuleManager,
    RecordControl,
    RecordType,
    SafeAreaFitter,
    TimeAssit,
    UIBase,
    UIManager,
} from "@hysf/core-cocos";
import type { PlatformBase } from "@hysf/core-cocos";

const { ccclass } = _decorator;

interface SmokeEvents {
    readonly ping: { readonly seq: number };
}

@ccclass("SmokeScenePanel")
class SmokeScenePanel extends UIBase<string> {
    public lastParam = "";
    public openedCount = 0;
    public closedCount = 0;

    public override setParameters(params: string): void {
        this.lastParam = params;
    }

    public override onOpened(): void {
        this.openedCount += 1;
    }

    public override onClosed(): void {
        this.closedCount += 1;
    }
}

export interface CoreSmokeTestSummary {
    readonly passed: boolean;
    readonly lines: readonly string[];
}

// 维护者在浏览器或真机中一键端到端验证 Core 底层模块（Log/Common/Record/Load/UI/Audio）的运行时闭环。
export async function runCoreModulesSmokeTest(hostNode: Node, platform: PlatformBase): Promise<CoreSmokeTestSummary> {
    const lines: string[] = [];

    // 1. Log
    CoreLog.log("CoreSmoke", "开始执行 Core 全模块自检");
    lines.push("Log: CoreLog 自定义标签输出正常");

    // 2. EventBus
    const bus = new EventBus<SmokeEvents>();
    let receivedSeq = 0;
    const unsubscribe = bus.subscribe("ping", ({ seq }) => {
        receivedSeq = seq;
    });
    bus.publish("ping", { seq: 42 });
    unsubscribe();
    bus.dispose();
    if (receivedSeq !== 42) {
        throw new Error(`EventBus 校验失败：期望 42，实际 ${receivedSeq}`);
    }
    lines.push("Common/EventBus: 订阅、发布与退订正常");

    // 3. RecordControl + TimeAssit + LocalStorage
    const recordControl = RecordControl.getInstance();
    const record = recordControl.getRecord("core_smoke_daily_clicks");
    const before = record.getValue();
    record.increment(RecordType.Day, 1);
    const after = record.getValue();
    const nowSec = TimeAssit.getCurrentTime();
    const nextReset = TimeAssit.getNextResetTime(nowSec, 0);
    if (after !== before + 1 || nextReset <= nowSec) {
        throw new Error(`Record/TimeAssit 校验失败：before=${before}, after=${after}`);
    }
    lines.push(`Record+TimeAssit: 日计数 ${before}->${after}，下次重置=${TimeAssit.formatHHMMSS(nextReset - nowSec)}`);

    // 4. ModuleManager + CommandScheduler + LoadPipeline + LoadProgressTracker
    const scheduler = CommandScheduler.getInstance();
    const modules = ModuleManager.getInstance();
    if (!modules.isStarted) {
        modules.start();
    }
    const stageOrder: string[] = [];
    const tracker = new LoadProgressTracker();
    const { accepted } = LoadPipeline.enqueue(
        [
            {
                id: "init",
                command: new AsyncLoadCommand(
                    async (report) => {
                        report(0.5, "自检阶段1");
                        await new Promise<void>((resolve) => setTimeout(resolve, 20));
                        stageOrder.push("init");
                    },
                    { weight: 1, statusText: "阶段1" },
                ),
            },
            {
                id: "after",
                dependsOn: ["init"],
                command: new AsyncLoadCommand(
                    async (report) => {
                        report(1, "自检阶段2");
                        await new Promise<void>((resolve) => setTimeout(resolve, 20));
                        stageOrder.push("after");
                    },
                    { weight: 2, statusText: "阶段2" },
                ),
            },
        ],
        { scheduler, tracker },
    );
    if (!accepted) {
        throw new Error("LoadPipeline.enqueue 返回 accepted=false");
    }
    await waitUntil(() => tracker.isFinished, 1500);
    if (!tracker.isSucceeded || stageOrder.join(">") !== "init>after") {
        throw new Error(`LoadPipeline 执行异常：order=${stageOrder.join(">")}, failed=${tracker.isFailed}`);
    }
    lines.push(`LoadPipeline: 2 阶段 DAG 完成，进度=${Math.round(tracker.progress * 100)}%`);

    // 5. UIManager + UIBase（场景路线）+ SafeAreaFitter
    const safeInsets = SafeAreaFitter.computeInsets(view.getVisibleSize(), sys.getSafeAreaRect(), 0);
    const uiHost = new Node("CoreSmokeUIHost");
    hostNode.addChild(uiHost);
    const existingUiManager = UIManager.tryGetInstance();
    const tempUiManager = existingUiManager ?? uiHost.addComponent(UIManager);
    const panelNode = new Node("CoreSmokePanel");
    const panel = panelNode.addComponent(SmokeScenePanel);
    try {
        const opened = tempUiManager.openSceneUI("core_smoke/panel", panel, "hello");
        if (!opened || panel.lastParam !== "hello" || panel.openedCount !== 1) {
            throw new Error("UIManager.openSceneUI 校验失败");
        }
        const closed = await tempUiManager.closeUIAsync(panel, true);
        if (!closed || panel.closedCount !== 1 || panelNode.active) {
            throw new Error("UIManager.closeUIAsync 校验失败");
        }
        lines.push(`UI+SafeArea: 场景面板开闭正常，顶部安全区=${Math.round(safeInsets.top)}`);
    } finally {
        panelNode.destroy();
        if (!existingUiManager) {
            uiHost.destroy();
        }
    }

    // 6. AudioManager（2D 双源就绪与音量/中断能力校验）
    const audioHost = new Node("CoreSmokeAudioHost");
    hostNode.addChild(audioHost);
    const existingAudio = AudioManager.tryGetInstance();
    const audio = existingAudio ?? audioHost.addComponent(AudioManager);
    try {
        audio.setMusicVolume(0.75);
        audio.setSoundVolume(0.8);
        const boundInterruption = audio.bindPlatformAudioInterruption(
            platform as unknown as { registerAudioInterruption?: (onBegin: () => void, onEnd: () => void) => void },
        );
        lines.push(`Audio(2D): 音量=${audio.musicVolume}/${audio.soundVolume}，微信中断绑定=${boundInterruption}`);
    } finally {
        if (!existingAudio) {
            audioHost.destroy();
        }
    }

    return { passed: true, lines };
}

// 切换高频诊断分类（Resource / Pool / Load / Command）的日志输出开关。
export function toggleVerboseCoreLogs(enable: boolean): void {
    const config = LogConfig.createDefault({
        categories: {
            [LogCategory.Resource]: enable,
            [LogCategory.Pool]: enable,
            [LogCategory.Load]: enable,
            [LogCategory.Command]: enable,
        },
    });
    CoreLog.configure(config);
    CoreLog.log(
        LogCategory.Platform,
        `[CoreSmoke] 高频诊断日志已${enable ? "开启" : "关闭"}（Resource/Pool/Load/Command）。`,
    );
}

function waitUntil(predicate: () => boolean, timeoutMs: number): Promise<void> {
    const startedAt = Date.now();
    return new Promise<void>((resolve, reject) => {
        const check = (): void => {
            if (predicate()) {
                resolve();
                return;
            }
            if (Date.now() - startedAt >= timeoutMs) {
                reject(new Error("等待 CommandScheduler 推进超时，请确认宿主 update(dt) 正在调用 ModuleManager.tick(dt)。"));
                return;
            }
            setTimeout(check, 16);
        };
        check();
    });
}
