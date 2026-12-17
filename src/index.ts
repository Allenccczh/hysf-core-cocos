// Platform & AppConfig (v0.1.0 - v0.2.0 保持完全向后兼容)
export { AppConfig } from "./AppConfig.js";
export type { AppConfigItem } from "./AppConfig.js";
export { getRuntimePlatformType, initConfig, PLATFORM_TYPE } from "./PlatformType.js";
export { ContentVariant } from "./sdk/ContentVariant.js";
export { PlatformBase } from "./sdk/PlatformBase.js";
export type {
    PlatformEventHandler,
    PlatformResultCallback,
    PlatformSafeArea,
    PlatformShowInfo,
    PlatformShowListener,
} from "./sdk/PlatformBase.js";
export { PlatformBl } from "./sdk/PlatformBl.js";
export { PlatformBytedance } from "./sdk/PlatformBytedance.js";
export { PlatformKs } from "./sdk/PlatformKs.js";
export { PlatformManager } from "./sdk/PlatformManager.js";
export type { PlatformInitOptions } from "./sdk/PlatformManager.js";
export type {
    PlatformAuthState,
    PlatformData,
    PlatformLaunchOptions,
    PlatformRequest,
    PlatformUpdateManager,
    PlatformUserInfoButton,
} from "./sdk/PlatformSdk.js";
export { PlatformInfoWeb } from "./sdk/PlatformWeb.js";
export { PlatformWechat } from "./sdk/PlatformWechat.js";
export { PlatformInfoWindows } from "./sdk/PlatformWindows.js";
export { SdkEvent } from "./sdk/SdkEvent.js";

// Log
export { CoreLog } from "./log/CoreLog.js";
export type { LogTarget } from "./log/CoreLog.js";
export { LogCategory } from "./log/LogCategory.js";
export { LogConfig } from "./log/LogConfig.js";
export type { LogConfigOptions } from "./log/LogConfig.js";

// Common
export { AsyncCommand } from "./common/Commands/AsyncCommand.js";
export { Command } from "./common/Commands/Command.js";
export { CommandContext } from "./common/Commands/CommandContext.js";
export { CommandScheduler } from "./common/Commands/CommandScheduler.js";
export { CommandQueueMode, CommandState } from "./common/Commands/CommandState.js";
export { EventBus } from "./common/Events/EventBus.js";
export type { EventHandler, EventUnsubscribe, IEventBus } from "./common/Events/EventBus.js";
export { Module, ModuleManager } from "./common/Modules/Module.js";
export type { IModule, ModuleConstructor } from "./common/Modules/Module.js";
export { Singleton } from "./common/Singletons/Singleton.js";
export type { SingletonClass } from "./common/Singletons/Singleton.js";
export { LocalStorage } from "./common/Storage/LocalStorage.js";
export { TimeAssit } from "./common/TimeAssit.js";

// Record
export { CoreRecord, RecordType } from "./record/Record.js";
export type { RecordChangeEvent } from "./record/Record.js";
export { RecordControl } from "./record/RecordControl.js";
export { doRecord } from "./record/doRecord.js";
export { StageControl } from "./stage/StageControl.js";
export { SaveManager } from "./save/SaveManager.js";

// Net
export { HttpJsonRequester } from "./net/HttpJsonRequester.js";
export { ShortConnect, ShortConnectError } from "./net/ShortConnect.js";
export type { BaseAck } from "./net/ShortConnect.js";
export type { JsonArray, JsonObject, JsonValue } from "./net/HttpJsonRequester.js";
export { HttpRequestTimeoutError, HttpTextRequester } from "./net/HttpTextRequester.js";
export type { HttpMethod, HttpRequestOptions } from "./net/HttpTextRequester.js";
export { RequestController } from "./net/RequestSignal.js";
export type { RequestSignal } from "./net/RequestSignal.js";

// Config
export { ConfigCommand } from "./config/ConfigCommand.js";
export { ConfigService } from "./config/ConfigService.js";
export type { ConfigResult } from "./config/ConfigService.js";

// Login
export { PortalLoginCommand } from "./login/PortalLoginCommand.js";
export { PortalLoginService } from "./login/PortalLoginService.js";
export type { PortalLoginResult } from "./login/PortalLoginService.js";
export { LoginCommand } from "./login/LoginCommand.js";
export { LoginService } from "./login/LoginService.js";
export type { BackgroundLoginOptions, LoginAck, LoginResult } from "./login/LoginService.js";
export type { LoginRecord } from "./login/LoginSave.js";
export { PortalError } from "./login/Portal.js";

// Load
export { AsyncLoadCommand, LoadCommand } from "./load/LoadCommand.js";
export type { LoadCommandOptions, LoadProgressReporter } from "./load/LoadCommand.js";
export { LoadPipeline } from "./load/LoadPipeline.js";
export type { LoadPipelineStep } from "./load/LoadPipeline.js";
export { LoadProgressTracker } from "./load/LoadProgressTracker.js";

// Pool
export { NodePool } from "./pool/NodePool.js";
export type { NodePoolOptions } from "./pool/NodePool.js";

// Resource
export { ResourceHandle } from "./resource/ResourceHandle.js";
export { ResourceManager } from "./resource/ResourceManager.js";
export { SwitchSceneCommand } from "./resource/SwitchSceneCommand.js";

// UI
export type { IUIParameterReceiver } from "./ui/IUIParameterReceiver.js";
export { SafeAreaFitter } from "./ui/SafeAreaFitter.js";
export type { SafeAreaInsets } from "./ui/SafeAreaFitter.js";
export { UIBase } from "./ui/UIBase.js";
export type { UIClosedEvent, UIEventMap, UIOpenedEvent } from "./ui/UIEvents.js";
export { UIManager } from "./ui/UIManager.js";
export type { OpenUIOptions } from "./ui/UIManager.js";

// Audio
export { AudioManager } from "./audio/AudioManager.js";
export type { AudioInterruptionProvider, PlaySoundOptions } from "./audio/AudioManager.js";
