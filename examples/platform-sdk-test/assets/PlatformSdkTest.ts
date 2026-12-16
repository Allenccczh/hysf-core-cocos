import { _decorator, Button, Component, error, instantiate, isValid, Label, log, Node, UITransform, warn } from "cc";
import {
    AppConfig,
    CommandScheduler,
    ConfigCommand,
    LoadPipeline,
    LoginCommand,
    LoginService,
    StageControl,
    PortalLoginCommand,
    PortalError,
    ShortConnect,
    ShortConnectError,
    ContentVariant,
    ModuleManager,
    PLATFORM_TYPE,
    PlatformBl,
    PlatformBytedance,
    PlatformKs,
    PlatformManager,
    PlatformWechat,
    SdkEvent,
} from "@hysf/core-cocos";
import type { AppConfigItem, PlatformAuthState, PlatformBase, PlatformShowInfo } from "@hysf/core-cocos";
import { runCoreModulesSmokeTest, toggleVerboseCoreLogs } from "./CoreModulesSmokeTest";
import { CloudSaveTestPanel } from "./CloudSaveTestPanel";
import { bootstrapPlatform } from "./PlatformBootstrap";
import { CURRENT_GAME_ID, TEST_ALBUM_IMAGE_PATH } from "./QuickStartAppConfigs";

const { ccclass, property } = _decorator;

const AD_FIELDS: Partial<Record<PLATFORM_TYPE, { reward: keyof AppConfigItem; interstitial?: keyof AppConfigItem }>> = {
    [PLATFORM_TYPE.WECHAT]: { reward: "wechatAdID", interstitial: "wechatIAdID" },
    [PLATFORM_TYPE.BYTEDANCE]: { reward: "byteAdID", interstitial: "byteIAdID" },
    [PLATFORM_TYPE.KUAISHOU]: { reward: "ksAdID", interstitial: "ksIAdID" },
    [PLATFORM_TYPE.BILIBILI]: { reward: "blAdID" },
};
const AUTH_STATE_LABELS: Record<PlatformAuthState, string> = {
    0: "已授权(0)",
    1: "未设置(1)",
    2: "已拒绝(2)",
};
const VARIANT_PRESETS: ReadonlyArray<{ label: string; gameID: number | null; platform: PLATFORM_TYPE | null }> = [
    { label: "实际运行值", gameID: null, platform: null },
    { label: "4001 / WECHAT", gameID: 4001, platform: PLATFORM_TYPE.WECHAT },
    { label: "4002 / BYTEDANCE", gameID: 4002, platform: PLATFORM_TYPE.BYTEDANCE },
    { label: "4003 / KUAISHOU", gameID: 4003, platform: PLATFORM_TYPE.KUAISHOU },
    { label: "4004 / BILIBILI", gameID: 4004, platform: PLATFORM_TYPE.BILIBILI },
];

const GRID_START_Y = 304;
const GRID_ROW_STEP = 47;
const GRID_COL_X = [-166, 166] as const;
const BUTTON_WIDTH = 316;
const BUTTON_HEIGHT = 42;
const PREVIEW_CALLBACK_TIMEOUT_MS = 1200;

interface ButtonSpec {
    name: string;
    label: string;
    existingButton?: Button;
    onClick: () => void;
}

interface ButtonBinding {
    button: Button;
    onClick: () => void;
}

// 判断当前平台是否为浏览器／编辑器模拟环境（无原生小游戏宿主）。
function isBrowserPreview(platform: PlatformBase): boolean {
    return platform.platformType === PLATFORM_TYPE.WINDOWS || platform.platformType === PLATFORM_TYPE.WEBMOBILE;
}

// 读取当前已选 AppConfig 中指定字符串配置字段。
function getConfiguredAdUnitId(field: keyof AppConfigItem): string {
    const value = AppConfig.getAppConfig()[field];
    return typeof value === "string" ? value.trim() : "";
}

// 将错误对象格式化为界面可读文本。
function formatErrorMessage(cause: unknown): string {
    if (cause instanceof Error && cause.message) {
        return cause.message;
    }
    if (typeof cause === "string" && cause.trim()) {
        return cause;
    }
    try {
        return JSON.stringify(cause);
    } catch {
        return String(cause);
    }
}

// 为回调型调用增加超时兜底，防止平台不回调或旧缓存分包导致界面永久卡住。
function runCallbackWithFallback(
    executor: (done: (message: string) => void) => void,
    fallbackMessage: string,
    timeoutMs: number,
): Promise<string> {
    return new Promise<string>((resolve) => {
        let settled = false;
        const timer = timeoutMs > 0
            ? setTimeout(() => {
                if (!settled) {
                    settled = true;
                    resolve(fallbackMessage);
                }
            }, timeoutMs)
            : undefined;
        const done = (message: string): void => {
            if (!settled) {
                settled = true;
                if (timer !== undefined) {
                    clearTimeout(timer);
                }
                resolve(message);
            }
        };
        try {
            executor(done);
        } catch (cause) {
            warn("[PlatformSdkTest] 调用平台接口抛出异常", cause);
            done(fallbackMessage);
        }
    });
}

// 统一调整节点宽高与局部位置。
function configureNodeRect(node: Node, x: number, y: number, width: number, height: number): void {
    node.setPosition(x, y, 0);
    const transform = node.getComponent(UITransform);
    if (transform) {
        transform.setContentSize(width, height);
    }
}

// 统一调整 Label 字号与行高。
function configureLabelStyle(label: Label, fontSize: number, lineHeight: number): void {
    label.fontSize = fontSize;
    label.lineHeight = lineHeight;
}

// 按 QuickStart.md 业务接入路径初始化并点测 Cocos 版本支持的全部平台能力。
@ccclass("PlatformSdkTest")
export class PlatformSdkTest extends Component {
    @property(Label) private m_platformLabel: Label = null!;
    @property(Label) private m_statusLabel: Label = null!;
    @property(Button) private m_loginButton: Button = null!;
    @property(Button) private m_rewardButton: Button = null!;
    @property(Button) private m_interstitialButton: Button = null!;

    @property({ tooltip: "Windows / Web 测试账号" }) private m_debugAccount = "TESTCORE_COCOS";

    private m_infoLabel?: Label;
    private m_platform?: PlatformBase;
    private m_unsubscribeShow?: () => void;
    private m_unsubscribeStage?: () => void;
    private m_savePanel?: CloudSaveTestPanel;
    private m_loginTask?: Promise<string>;
    private readonly m_buttonBindings: ButtonBinding[] = [];
    private m_busy = false;
    private m_targetFrameRate = 60;
    private m_variantIndex = 0;
    private m_verboseLogsEnabled = false;

    // 通过 QuickStart 启动入口完成初始化，再构建完整测试按钮面板。
    protected onLoad(): void {
        this.layoutHeaderAndStatus();
        this.m_statusLabel.string = "正在初始化…";

        try {
            const { platform: sdk, platformType } = bootstrapPlatform({
                gameID: CURRENT_GAME_ID,
                onEvent: (event, payload) => this.handleSdkEvent(event, payload),
            });
            this.m_platform = sdk;
            this.m_unsubscribeShow = sdk.addShowListener((info) => this.handlePlatformShow(info));
            if (sdk instanceof PlatformWechat) {
                sdk.registerAudioInterruption(
                    () => log("[PlatformSdkTest] 微信音频中断开始"),
                    () => log("[PlatformSdkTest] 微信音频中断结束"),
                );
            }

            const appConfig = AppConfig.getAppConfig();
            const manager = PlatformManager.getInstance();
            this.m_platformLabel.string =
                `平台 ${PLATFORM_TYPE[platformType]} · 系统 ${manager.getSystemType()} · GameID ${appConfig.gameID}`;
            log("[PlatformSdkTest] QuickStart 初始化完成", {
                platform: PLATFORM_TYPE[platformType],
                gameID: appConfig.gameID,
                name: appConfig.name,
            });

            // 启动 ModuleManager 并注册 CommandScheduler，供底层命令与 LoadPipeline 逐帧推进。
            CommandScheduler.getInstance();
            const moduleManager = ModuleManager.getInstance();
            if (!moduleManager.isStarted) {
                moduleManager.start();
            }

            this.buildButtonGrid(sdk);
            // 仅测试场景自动恢复，正式接入由业务选择时机。
            const stage = StageControl.getInstance();
            this.m_unsubscribeStage = stage.onCloudProgressAvailable(() => stage.restoreCloudProgress());
            this.refreshInfoBanner("启动");
            this.m_statusLabel.string = `初始化完成（${appConfig.name}），可点击下方按钮逐项测试`;
            this.setInteractable(true);
        } catch (cause) {
            error("[PlatformSdkTest] 平台初始化失败", cause);
            this.m_statusLabel.string = "平台初始化失败，请查看控制台";
            this.setInteractable(false);
        }
    }

    // 每帧推进 ModuleManager，驱动 CommandScheduler 等已注册模块。
    protected update(dt: number): void {
        const moduleManager = ModuleManager.getInstance();
        if (moduleManager.isStarted) {
            moduleManager.tick(dt);
        }
    }

    // 场景销毁时清理回前台订阅、停止模块管理器并移除所有测试按钮监听。
    protected onDestroy(): void {
        const moduleManager = ModuleManager.getInstance();
        if (moduleManager.isStarted) {
            moduleManager.stop();
        }
        this.m_unsubscribeShow?.();
        this.m_unsubscribeStage?.();
        this.m_unsubscribeShow = undefined;
        for (const { button, onClick } of this.m_buttonBindings) {
            button?.node?.off(Button.EventType.CLICK, onClick, this);
        }
        this.m_buttonBindings.length = 0;
    }

    // 调整标题、平台栏、实时状态栏与底部结果栏布局。
    private layoutHeaderAndStatus(): void {
        const titleNode = this.node.getChildByName("Title");
        if (titleNode) {
            configureNodeRect(titleNode, 0, 442, 640, 46);
            const titleLabel = titleNode.getComponent(Label);
            if (titleLabel) {
                configureLabelStyle(titleLabel, 34, 42);
            }
        }

        configureNodeRect(this.m_platformLabel.node, 0, 398, 660, 34);
        configureLabelStyle(this.m_platformLabel, 21, 28);

        const infoNode = instantiate(this.m_platformLabel.node);
        infoNode.name = "RuntimeInfo";
        infoNode.parent = this.node;
        configureNodeRect(infoNode, 0, 354, 660, 44);
        const infoLabel = infoNode.getComponent(Label);
        if (infoLabel) {
            configureLabelStyle(infoLabel, 18, 22);
            infoLabel.string = "入口状态：初始化中…";
            this.m_infoLabel = infoLabel;
        }

        configureNodeRect(this.m_statusLabel.node, 0, -372, 660, 166);
        configureLabelStyle(this.m_statusLabel, 20, 27);
    }

    // 复用场景按钮样式，按两列生成平台能力测试按钮。
    private buildButtonGrid(platform: PlatformBase): void {
        const specs: ButtonSpec[] = [
            { name: "Login", label: "测试登录", existingButton: this.m_loginButton, onClick: this.testLogin },
            { name: "Share", label: "测试分享", onClick: this.testShare },
            { name: "Reward", label: "测试激励广告", existingButton: this.m_rewardButton, onClick: this.testReward },
            { name: "Interstitial", label: "测试插屏广告", existingButton: this.m_interstitialButton, onClick: this.testInterstitial },
            { name: "CheckSidebar", label: "检测侧边栏", onClick: this.testCheckSidebar },
            { name: "NavigateSidebar", label: "跳转侧边栏", onClick: this.testNavigateSidebar },
            { name: "CheckShortcut", label: "检查桌面快捷", onClick: this.testCheckShortcut },
            { name: "AddShortcut", label: "添加桌面快捷", onClick: this.testAddShortcut },
            { name: "CheckAuthorize", label: "查询用户授权", onClick: this.testCheckAuthorize },
            { name: "Authorize", label: "请求用户授权", onClick: this.testAuthorize },
            { name: "OpenSetting", label: "打开授权设置", onClick: this.testOpenSetting },
            { name: "GetUserInfo", label: "获取用户信息", onClick: this.testGetUserInfo },
            { name: "CheckSubscribe", label: "查询订阅状态", onClick: this.testCheckSubscribe },
            { name: "RequestSubscribe", label: "请求订阅消息", onClick: this.testRequestSubscribe },
            { name: "VibrateShort", label: "测试短振动", onClick: this.testVibrateShort },
            { name: "FrameRate", label: "切换帧率 30/60", onClick: this.testSetFrameRate },
            { name: "CloudStorage", label: "写入云存储", onClick: this.testSetUserCloudStorage },
            { name: "SaveAlbum", label: "保存图片相册", onClick: this.testSavePictureToAlbum },
            { name: "UpdateManager", label: "检查版本更新", onClick: this.testUpdateManager },
            { name: "ReportScene", label: "上报场景/环境", onClick: this.testReportSceneAndInfo },
            { name: "ContentVariant", label: "切换内容变体", onClick: this.testCycleContentVariant },
            { name: "ChannelExtra", label: this.getChannelExtensionLabel(platform), onClick: this.testChannelExtension },
            { name: "CoreSmoke", label: "自检底层模块", onClick: this.testCoreModules },
            { name: "ToggleLog", label: "切换诊断日志", onClick: this.testToggleVerboseLogs },
            { name: "CloudSave", label: "云存档测试", onClick: this.openCloudSave },
        ];

        specs.forEach((spec, index) => {
            const row = Math.floor(index / 2);
            const col = index % 2;
            const button = spec.existingButton ?? this.cloneTestButton(spec.name);
            const node = button.node;
            const last = index === specs.length - 1;
            configureNodeRect(node, last ? 0 : GRID_COL_X[col], GRID_START_Y - row * GRID_ROW_STEP,
                last ? 648 : BUTTON_WIDTH, BUTTON_HEIGHT);

            const labelNode = node.getChildByName("Label");
            if (labelNode) {
                configureNodeRect(labelNode, 0, 0, BUTTON_WIDTH - 16, BUTTON_HEIGHT);
                const label = labelNode.getComponent(Label);
                if (label) {
                    label.string = spec.label;
                    configureLabelStyle(label, 21, 28);
                }
            }

            node.on(Button.EventType.CLICK, spec.onClick, this);
            this.m_buttonBindings.push({ button, onClick: spec.onClick });
        });
    }

    // 以场景内既有按钮为模板克隆新按钮，保持视觉与交互配置一致。
    private cloneTestButton(name: string): Button {
        const clone = instantiate(this.m_loginButton.node);
        clone.name = name;
        clone.parent = this.node;
        const button = clone.getComponent(Button);
        if (!button) {
            throw new Error(`Cloned button node ${name} is missing Button component.`);
        }
        return button;
    }

    // 返回当前运行平台对应的渠道扩展按钮标题。
    private getChannelExtensionLabel(platform: PlatformBase): string {
        if (platform instanceof PlatformWechat) {
            return "微信：已添加检测";
        }
        if (platform instanceof PlatformBytedance) {
            return "抖音：信息流订阅";
        }
        if (platform instanceof PlatformKs) {
            return "快手：添加常用";
        }
        if (platform instanceof PlatformBl) {
            return "B站：重启/退出";
        }
        return "重启小游戏接口";
    }

    // 处理平台转发的通用原生事件，记录到控制台并在界面反馈关键通知。
    private handleSdkEvent(event: SdkEvent, payload?: unknown): void {
        log(`[PlatformSdkTest] 收到 SdkEvent.${event}`, payload);
        if (isValid(this, true) && event !== SdkEvent.CHECK_SCENE) {
            this.m_statusLabel.string = `收到平台事件：${event}`;
        }
    }

    // 响应切回前台快照刷新，实时更新顶部入口与侧边栏状态。
    private handlePlatformShow(info: PlatformShowInfo): void {
        log("[PlatformSdkTest] 切回前台快照", info);
        if (!isValid(this, true)) {
            return;
        }
        this.refreshInfoBanner("回前台");
        this.m_statusLabel.string = info.isFromSidebar
            ? `切回前台：已从侧边栏进入（scene=${info.scene || "-"}）`
            : `切回前台：非侧边栏入口（scene=${info.scene || "-"}）`;
    }

    // 刷新顶部摘要栏：展示侧边栏、桌面、安全区及当前内容变体状态。
    private refreshInfoBanner(phase: string): void {
        const platform = this.m_platform;
        if (!platform || !this.m_infoLabel) {
            return;
        }
        const info = platform.lastShowInfo;
        const sidebarText = info.isFromSidebar ? "是" : "否";
        const desktopText = platform.checkDesktop() ? "是" : "否";
        const sceneText = info.scene || "-";
        const variantPlatform = PLATFORM_TYPE[ContentVariant.getPlatformType()];
        const variantGameId = ContentVariant.getGameID();
        this.m_infoLabel.string =
            `[${phase}] 场景:${sceneText} · 侧边栏:${sidebarText} · 桌面:${desktopText} · 安全区:${platform.safeArea.top}/${platform.safeArea.bottom}\n` +
            `内容变体: GameID ${variantGameId} / ${variantPlatform}`;
    }

    // 仅对本次登录所需的服务地址进行检查。
    private requireUrl(value: string, field: string): string {
        const message = `远程配置缺少有效的 ${field}`;
        // 部分小游戏宿主没有 URL 构造器，先检查完整的协议、主机和端口。
        const match = /^https?:\/\/(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[\da-f:]+\])(?::(\d{1,5}))?(?:[/?#][^\s\\]*)?$/i.exec(value);
        if (!match || Number(match[1]) > 65535) throw new Error(message);
        if (typeof URL === "function") {
            try {
                new URL(value);
            } catch {
                throw new Error(message);
            }
        }
        return value;
    }

    // 测试页复用当前场景，返回时保留云存档开关和登录。
    private openCloudSave(): void {
        this.m_savePanel ??= new CloudSaveTestPanel(this.node, this.m_loginButton,
            () => this.ensureLogin(), () => this.setSavePageVisible(false));
        this.setSavePageVisible(true);
    }

    // 保留顶部平台信息，首页与云存档表单互斥显示。
    private setSavePageVisible(visible: boolean): void {
        for (const { button } of this.m_buttonBindings) button.node.active = !visible;
        this.m_infoLabel!.node.active = !visible;
        this.m_statusLabel.node.active = !visible;
        this.node.getChildByName("Title")!.getComponent(Label)!.string = visible ? "云存档测试" : "平台 SDK 测试";
        this.m_savePanel!.setVisible(visible, !!this.m_loginTask);
    }

    // 首页和云存档测试页共享一次登录。
    private testLogin(): void {
        void this.runTest("登录", () => this.ensureLogin());
    }

    // 登录进行中复用请求，成功后复用已确认的玩家编号。
    private ensureLogin(): Promise<string> {
        if (this.m_loginTask) return this.m_loginTask;
        if (LoginService.currentLogin) return Promise.resolve(`已登录 · playerID = ${LoginService.currentLogin.playerID}`);
        this.m_loginTask = this.loginWithConfig(this.m_platform!).catch(cause => {
            error("[PlatformSdkTest] 登录失败", cause);
            return "登录失败，请查看控制台";
        }).then(message => {
            this.m_loginTask = undefined;
            if (isValid(this, true)) this.m_savePanel?.onLoginFinished(message);
            return message;
        });
        return this.m_loginTask;
    }

    // 桌面和浏览器只下载配置并登录游戏服。
    private async loginWithConfig(platform: PlatformBase): Promise<string> {
        const configUrl = AppConfig.getAppConfig().configUrl;
        if (!configUrl?.trim()) return "请先配置远程配置地址";
        const type = platform.platformType;
        const debug = type === PLATFORM_TYPE.WINDOWS || type === PLATFORM_TYPE.WEBMOBILE;
        if (debug && !this.m_debugAccount.trim()) return "请配置调试账号";
        if (CommandScheduler.getInstance().hasPendingCommands) return "有命令正在执行，请稍后重试";

        const config = new ConfigCommand(configUrl, type);
        const portal = debug ? undefined : PortalLoginCommand.createDeferred(() => {
            this.requireUrl(config.result!.serverUrl, "serverUrl");
            return this.requireUrl(config.result!.portalUrl, "portalUrl");
        });
        const login = LoginCommand.createDeferred(() => {
            ShortConnect.initialize(this.requireUrl(config.result!.serverUrl, "serverUrl"));
            return portal ? portal.result! : { accountName: this.m_debugAccount.trim() };
        });
        const { tracker, accepted } = LoadPipeline.enqueue([
            { id: "config", command: config },
            ...(portal ? [{ id: "portalLogin", command: portal, dependsOn: ["config"] }] : []),
            { id: "login", command: login, dependsOn: [portal ? "portalLogin" : "config"] },
        ]);
        if (!accepted) return "登录命令未加入队列";
        while (!tracker.isFinished) {
            await new Promise<void>(resolve => setTimeout(resolve, 16));
        }
        const failure = tracker.firstFailure;
        if (failure instanceof PortalError || failure instanceof ShortConnectError) {
            const stage = failure instanceof PortalError ? "Portal" : "游戏服";
            return `${stage}登录失败（${failure.code}）${failure.message}`;
        }
        if (tracker.isFailed) {
            const stage = config.failure ? "配置加载" : portal?.failure ? "平台登录" : "游戏服登录";
            return `${stage}失败：${failure instanceof Error ? failure.message : "请查看日志"}`;
        }
        return login.result ? `登录成功  ·  playerID = ${login.result.playerID}` : "登录已取消";
    }

    // 测试原生好友分享或浏览器模拟分享，不等待回调，拉起即完成测试。
    private testShare(): void {
        void this.runTest("分享", async (platform) => {
            if (isBrowserPreview(platform)) {
                platform.shareApp();
                return "分享模拟成功";
            }
            platform.shareApp();
            return "已拉起分享界面";
        });
    }

    // 测试激励广告的模拟结果或完整观看回调。
    private testReward(): void {
        void this.runTest("激励广告", async (platform) => {
            const fields = AD_FIELDS[platform.platformType];
            if (fields && !getConfiguredAdUnitId(fields.reward)) {
                return "请在 QuickStartAppConfigs.ts 填写当前平台的激励广告位";
            }
            const completed = await new Promise<boolean>((resolve) => platform.showRewardAd(resolve));
            if (!completed) {
                return "激励广告未完整观看或播放失败";
            }
            return fields ? "激励广告已完整观看" : "激励广告模拟成功";
        });
    }

    // 测试插屏广告的展示回调。
    private testInterstitial(): void {
        void this.runTest("插屏广告", async (platform) => {
            const field = AD_FIELDS[platform.platformType]?.interstitial;
            if (platform.platformType !== PLATFORM_TYPE.WECHAT && field && !getConfiguredAdUnitId(field)) {
                return "请在 QuickStartAppConfigs.ts 填写当前平台的插屏广告位";
            }
            const shown = await new Promise<boolean>((resolve) => platform.showInterstitialAd(resolve));
            if (shown) {
                return "插屏广告展示成功";
            }
            if (platform.platformType === PLATFORM_TYPE.WECHAT) {
                return "微信插屏广告当前已禁用";
            }
            return field ? "插屏广告展示失败" : "当前平台不支持插屏广告";
        });
    }

    // 检测宿主是否支持侧边栏入口并刷新当前侧边栏来源状态。
    private testCheckSidebar(): void {
        void this.runTest("检测侧边栏", async (platform) => {
            const available = await platform.checkSidebarAvailableAsync();
            this.refreshInfoBanner("检测");
            if (isBrowserPreview(platform) || platform.platformType === PLATFORM_TYPE.WECHAT) {
                return "当前平台不支持侧边栏入口";
            }
            const fromSidebar = platform.isFromSidebar();
            const info = platform.lastShowInfo;
            return `侧边栏可用=${available} · 来自侧边栏=${fromSidebar}（scene=${info.scene || "-"}）`;
        });
    }

    // 请求宿主跳转到侧边栏入口场景。
    private testNavigateSidebar(): void {
        void this.runTest("跳转侧边栏", async (platform) => {
            const navigated = await platform.navigateToSidebarAsync();
            if (navigated) {
                return "已发起侧边栏跳转，请从侧边栏卡片复访返回";
            }
            if (isBrowserPreview(platform) || platform.platformType === PLATFORM_TYPE.WECHAT) {
                return "当前平台不支持跳转侧边栏";
            }
            return "跳转侧边栏失败，请查看控制台";
        });
    }

    // 检查桌面入口状态与原生快捷方式状态。
    private testCheckShortcut(): void {
        void this.runTest("检查桌面快捷", async (platform) => {
            const preview = isBrowserPreview(platform);
            const fromDesktop = platform.checkDesktop();
            return await runCallbackWithFallback(
                (done) => {
                    platform.checkshortcut({
                        success: (res) => done(`来自桌面=${fromDesktop} · 快捷方式查询成功：${formatErrorMessage(res)}`),
                        fail: (cause) => {
                            warn("[PlatformSdkTest] 查询桌面快捷方式失败", cause);
                            done(preview ? "当前平台不支持桌面快捷方式" : `来自桌面=${fromDesktop} · 快捷方式查询不支持或失败`);
                        },
                    });
                },
                "当前平台不支持桌面快捷方式",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 请求添加原生桌面快捷方式。
    private testAddShortcut(): void {
        void this.runTest("添加桌面快捷", async (platform) => {
            const preview = isBrowserPreview(platform);
            return await runCallbackWithFallback(
                (done) => {
                    platform.addshortcut({
                        success: () => done("添加桌面快捷方式成功"),
                        fail: (cause) => {
                            warn("[PlatformSdkTest] 添加桌面快捷方式失败", cause);
                            done(preview ? "当前平台不支持添加桌面快捷方式" : "添加桌面快捷方式失败或当前平台不支持");
                        },
                    });
                },
                "当前平台不支持添加桌面快捷方式",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 查询 scope.userInfo 授权状态。
    private testCheckAuthorize(): void {
        void this.runTest("查询用户授权", async (platform) => {
            const state = await new Promise<PlatformAuthState>((resolve) =>
                platform.checkAuthorize("scope.userInfo", resolve),
            );
            if (isBrowserPreview(platform)) {
                return "当前平台不支持查询用户授权";
            }
            return `scope.userInfo 授权状态：${AUTH_STATE_LABELS[state]}`;
        });
    }

    // 主动请求 scope.userInfo 原生授权。
    private testAuthorize(): void {
        void this.runTest("请求用户授权", async (platform) => {
            const preview = isBrowserPreview(platform);
            return await runCallbackWithFallback(
                (done) => {
                    platform.authorize({
                        scope: "scope.userInfo",
                        success: () => done("用户授权请求成功"),
                        fail: (cause) => {
                            warn("[PlatformSdkTest] 请求用户授权失败", cause);
                            done(preview ? "当前平台不支持请求用户授权" : "用户授权被拒绝、失败或当前平台不支持");
                        },
                    });
                },
                "当前平台不支持请求用户授权",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 打开小游戏原生授权设置页。
    private testOpenSetting(): void {
        void this.runTest("打开授权设置", async (platform) => {
            const preview = isBrowserPreview(platform);
            return await runCallbackWithFallback(
                (done) => {
                    platform.openSetting({
                        success: () => done("已从原生授权设置页返回"),
                        fail: (cause) => {
                            warn("[PlatformSdkTest] 打开授权设置页失败", cause);
                            done(preview ? "当前平台不支持打开授权设置" : "打开授权设置失败或当前平台不支持");
                        },
                    });
                },
                "当前平台不支持打开授权设置",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 获取原生用户资料。
    private testGetUserInfo(): void {
        void this.runTest("获取用户信息", async (platform) => {
            const preview = isBrowserPreview(platform);
            return await runCallbackWithFallback(
                (done) => {
                    platform.getUserInfo(
                        (info) => {
                            log("[PlatformSdkTest] 用户信息", info);
                            const nickName = typeof info.nickName === "string" ? info.nickName : "已取得";
                            done(`获取用户信息成功（nickName=${nickName}）`);
                        },
                        (cause) => {
                            warn("[PlatformSdkTest] 获取用户信息失败", cause);
                            done(preview ? "当前平台不支持获取用户信息" : "获取用户信息失败或当前平台不支持");
                        },
                    );
                },
                "当前平台不支持获取用户信息",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 查询订阅消息是否需要引导。
    private testCheckSubscribe(): void {
        void this.runTest("查询订阅状态", async (platform) => {
            const needGuide = await new Promise<boolean>((resolve) => platform.checkSubscribe(resolve));
            if (isBrowserPreview(platform)) {
                return "当前平台不支持查询订阅状态";
            }
            return `订阅状态查询完成：需要引导=${needGuide}`;
        });
    }

    // 请求已配置的订阅消息模板。
    private testRequestSubscribe(): void {
        void this.runTest("请求订阅消息", async (platform) => {
            const preview = isBrowserPreview(platform);
            return await runCallbackWithFallback(
                (done) => {
                    platform.requestSubscribeMessage({
                        success: () => done("订阅消息请求已完成"),
                        fail: (cause) => {
                            warn("[PlatformSdkTest] 请求订阅消息失败", cause);
                            done(preview ? "当前平台不支持订阅消息" : `订阅消息未完成：${formatErrorMessage(cause)}`);
                        },
                    });
                },
                "当前平台不支持订阅消息",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 测试原生短振动接口。
    private testVibrateShort(): void {
        void this.runTest("短振动", async (platform) => {
            platform.vibrateShort();
            if (isBrowserPreview(platform)) {
                return "当前平台不支持短振动";
            }
            return "已调用 vibrateShort()，请在真机感受振动并查看日志";
        });
    }

    // 在 30 与 60 之间切换目标帧率。
    private testSetFrameRate(): void {
        void this.runTest("切换帧率", async (platform) => {
            this.m_targetFrameRate = this.m_targetFrameRate === 60 ? 30 : 60;
            platform.setFrameRate(this.m_targetFrameRate);
            if (isBrowserPreview(platform)) {
                return "当前平台不支持设置原生帧率";
            }
            return `已请求设置首选帧率为 ${this.m_targetFrameRate} FPS`;
        });
    }

    // 测试写入用户云存储。
    private testSetUserCloudStorage(): void {
        void this.runTest("写入云存储", async (platform) => {
            const value = String(Date.now());
            platform.setUserCloudStorage("hysf_sdk_test", value);
            if (isBrowserPreview(platform)) {
                return "当前平台不支持用户云存储";
            }
            return `已调用 setUserCloudStorage（key=hysf_sdk_test, value=${value}）`;
        });
    }

    // 测试保存本地或网络图片到系统相册。
    private testSavePictureToAlbum(): void {
        void this.runTest("保存图片到相册", async (platform) => {
            const preview = isBrowserPreview(platform);
            const path = TEST_ALBUM_IMAGE_PATH.trim() || "test_album_image.png";
            return await runCallbackWithFallback(
                (done) => {
                    platform.savePictureToAlbum(path, {
                        success: () => done("图片已保存到系统相册"),
                        fail: (cause) => {
                            warn("[PlatformSdkTest] 保存图片到相册失败", cause);
                            done(preview ? "当前平台不支持保存图片到相册" : `保存图片失败：${formatErrorMessage(cause)}`);
                        },
                    });
                },
                "当前平台不支持保存图片到相册",
                preview ? PREVIEW_CALLBACK_TIMEOUT_MS : 0,
            );
        });
    }

    // 测试获取原生版本更新管理器并绑定检查回调。
    private testUpdateManager(): void {
        void this.runTest("检查版本更新", async (platform) => {
            const updateManager = platform.getUpdateManager();
            if (!updateManager) {
                return "当前平台不支持版本更新管理器";
            }
            updateManager.onCheckForUpdate(({ hasUpdate }) => {
                log("[PlatformSdkTest] 检查更新结果", { hasUpdate });
                if (isValid(this, true)) {
                    this.m_statusLabel.string = hasUpdate ? "检测到新版本，正在后台下载" : "当前已是最新版本";
                }
            });
            updateManager.onUpdateReady(() => {
                log("[PlatformSdkTest] 新版本已就绪");
                if (isValid(this, true)) {
                    this.m_statusLabel.string = "新版本已下载就绪，可调用 applyUpdate()";
                }
            });
            updateManager.onUpdateFailed(() => {
                warn("[PlatformSdkTest] 新版本下载失败");
                if (isValid(this, true)) {
                    this.m_statusLabel.string = "新版本下载失败";
                }
            });
            return "已获取 UpdateManager 并监听版本更新回调";
        });
    }

    // 读取安全区、邀请人与设备信息，并调用 reportScene 上报场景耗时。
    private testReportSceneAndInfo(): void {
        void this.runTest("上报场景与环境信息", async (platform) => {
            const manager = PlatformManager.getInstance();
            const inviter = platform.getInviterSync();
            const safeArea = platform.safeArea;
            platform.reportScene(1001, 120);
            const summary = {
                device: PLATFORM_TYPE[manager.getDeviceType()],
                os: manager.getSystemType(),
                inviter,
                safeArea,
                lastShowInfo: platform.lastShowInfo,
            };
            log("[PlatformSdkTest] 环境信息与场景上报", summary);
            if (isBrowserPreview(platform)) {
                return `当前平台不支持原生场景上报（设备=${summary.device}, 邀请人=${inviter}, 安全区=${safeArea.top}/${safeArea.bottom}）`;
            }
            return `已调用 reportScene(1001,120) · 邀请人=${inviter} · 安全区=${safeArea.top}/${safeArea.bottom}`;
        });
    }

    // 循环切换 ContentVariant 预览覆盖，验证桌面与移动 Web 变体规则。
    private testCycleContentVariant(): void {
        void this.runTest("切换内容变体", async () => {
            this.m_variantIndex = (this.m_variantIndex + 1) % VARIANT_PRESETS.length;
            const preset = VARIANT_PRESETS[this.m_variantIndex];
            ContentVariant.localContentGameID = preset.gameID;
            ContentVariant.localContentPlatformType = preset.platform;
            const effectiveGameId = ContentVariant.getGameID();
            const effectivePlatform = ContentVariant.getPlatformType();
            const matched = preset.gameID !== null && preset.platform !== null
                ? ContentVariant.isVariant(preset.gameID, preset.platform)
                : false;
            log("[PlatformSdkTest] 切换内容变体", {
                preset: preset.label,
                effectiveGameId,
                effectivePlatform: PLATFORM_TYPE[effectivePlatform],
                matched,
            });
            this.refreshInfoBanner("变体");
            return `预设:${preset.label} → 实际生效 GameID=${effectiveGameId}, 平台=${PLATFORM_TYPE[effectivePlatform]}`;
        });
    }

    // 根据当前渠道执行对应的特有扩展能力，或验证原生重启接口。
    private testChannelExtension(): void {
        void this.runTest("渠道特有能力", async (platform) => {
            if (platform instanceof PlatformWechat) {
                const added = await new Promise<boolean>((resolve) => platform.checkIsAddedToMyMiniProgram(resolve));
                return `微信已添加到“我的小程序”=${added}`;
            }
            if (platform instanceof PlatformBytedance) {
                const channel = platform.getFeedGameChannel();
                const subscribed = await new Promise<boolean>((resolve) => platform.checkFeedSubscribeStatus(resolve));
                return `抖音信息流渠道=${channel} · 信息流订阅结果=${subscribed}`;
            }
            if (platform instanceof PlatformKs) {
                return await runCallbackWithFallback(
                    (done) => {
                        platform.addCommonUse({
                            success: () => done("快手添加到常用入口成功"),
                            fail: (cause) => {
                                warn("[PlatformSdkTest] 快手添加常用入口失败", cause);
                                done("快手添加到常用入口失败或取消");
                            },
                        });
                    },
                    "快手添加到常用入口失败或不支持",
                    0,
                );
            }
            if (platform instanceof PlatformBl) {
                platform.restartMiniProgramSync();
                return "已调用哔哩哔哩 restartMiniProgramSync / leaveMiniGame";
            }
            platform.restartMiniProgramSync();
            return "当前平台不支持原生重启小游戏";
        });
    }

    // 端到端自检 Log / EventBus / Record / LoadPipeline / UIManager / SafeArea / 2D Audio。
    private testCoreModules(): void {
        void this.runTest("Core底层模块自检", async (platform) => {
            const summary = await runCoreModulesSmokeTest(this.node, platform);
            log("[PlatformSdkTest] Core 底层模块自检通过", summary.lines);
            return `Core 自检全部通过（${summary.lines.length} 项）:\n${summary.lines.join(" | ")}`;
        });
    }

    // 运行时切换高频诊断分类（Resource / Pool / Load / Command）的 CoreLog 开关。
    private testToggleVerboseLogs(): void {
        this.m_verboseLogsEnabled = !this.m_verboseLogsEnabled;
        toggleVerboseCoreLogs(this.m_verboseLogsEnabled);
        this.m_statusLabel.string =
            `高频诊断日志（Resource/Pool/Load/Command）已${this.m_verboseLogsEnabled ? "开启" : "关闭"}，可在控制台观察 CoreLog 过滤效果`;
    }

    // 一次运行一项测试，并在场景仍有效时显示结果和恢复交互。
    private async runTest(name: string, operation: (platform: PlatformBase) => Promise<string>): Promise<void> {
        if (!this.m_platform || this.m_busy) {
            return;
        }
        this.m_busy = true;
        this.setInteractable(false);
        this.m_statusLabel.string = `正在测试${name}…`;
        log(`[PlatformSdkTest] 开始测试：${name}`);
        let status: string;
        try {
            status = await operation(this.m_platform);
        } catch (cause) {
            error(`[PlatformSdkTest] ${name}测试失败`, cause);
            status = `${name}测试失败，请查看控制台`;
        }
        if (isValid(this, true)) {
            this.m_statusLabel.string = status;
            this.m_busy = false;
            this.setInteractable(true);
        }
    }

    // 统一切换全部测试按钮的交互状态。
    private setInteractable(available: boolean): void {
        for (const { button } of this.m_buttonBindings) {
            if (button) {
                button.interactable = available;
            }
        }
    }
}
