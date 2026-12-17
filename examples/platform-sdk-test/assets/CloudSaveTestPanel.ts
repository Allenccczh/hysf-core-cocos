import { Button, Color, EditBox, error, instantiate, Label, Node, Sprite, UITransform } from "cc";
import { doRecord, LoginService, RecordControl, SaveManager, StageControl } from "@hysf/core-cocos";

// 校验用户输入的十进制整数，避免 Number 将空串和指数当成有效值。
function parseInteger(text: string): number | null {
    const value = Number(text);
    return /^[+-]?\d+$/.test(text) && value >= -2147483648 && value <= 2147483647 ? value : null;
}

// 存档与业务日志分别提交，共用首页登录状态。
export class CloudSaveTestPanel {
    private readonly m_root = new Node("CloudSavePanel");
    private readonly m_login: Label;
    private readonly m_switch: Label;
    private readonly m_stage: EditBox;
    private readonly m_key: EditBox;
    private readonly m_custom: EditBox;
    private readonly m_value: EditBox;
    private readonly m_reason: EditBox;
    private readonly m_customReason: EditBox;
    private readonly m_customData: EditBox;
    private readonly m_progress: Label;
    private readonly m_local: Label;
    private readonly m_result: Label;
    private m_loggingIn = false;

    // 沿用首页的按钮和字号，节点随场景销毁。
    public constructor(
        parent: Node, private readonly m_template: Button,
        private readonly m_ensureLogin: () => Promise<string>, back: () => void,
    ) {
        this.m_root.layer = parent.layer;
        this.m_root.parent = parent;
        this.m_login = this.label("LoginStatus", "", -150, 338, 336);
        this.m_switch = this.button("ToggleCloud", "", 176, 338, 288, () => this.toggle());
        this.m_progress = this.label("Progress", "", 0, 274, 640);
        this.m_stage = this.input("Stage", "关卡进度", "填写已解锁的序号", 218);
        this.m_local = this.label("LocalRecord", "", 0, 160, 640);
        this.m_key = this.input("Key", "Key", "记录主键", 104);
        this.m_custom = this.input("CustomKey", "CustomKey", "可留空", 40);
        this.m_value = this.input("Value", "Value", "永久记录的整数值", -24);
        this.m_key.node.on(EditBox.EventType.TEXT_CHANGED, this.preview, this);
        this.m_custom.node.on(EditBox.EventType.TEXT_CHANGED, this.preview, this);
        this.label("LogTitle", "业务日志", 0, -82, 640);
        this.m_reason = this.input("Reason", "Reason", "必填，如 STAGE", -138);
        this.m_customReason = this.input("CustomReason", "CustomReason", "可留空，如 startStage", -202);
        this.m_customData = this.input("CustomData", "CustomData", 'JSON，如 {"stageID":1001}', -266);
        this.button("Back", "返回首页", -218, -342, 204, back);
        this.button("Sync", "同步存档", 0, -342, 204, () => this.submit());
        this.button("Report", "上报日志", 218, -342, 204, () => this.report());
        this.m_result = this.label("Result", "", 0, -422, 640, 84);
    }

    // 生成指定大小的文字节点。
    private label(name: string, text: string, x: number, y: number, width: number, height = 46): Label {
        const node = new Node(name);
        node.layer = this.m_root.layer;
        node.parent = this.m_root;
        node.setPosition(x, y);
        const label = node.addComponent(Label);
        label.overflow = Label.Overflow.CLAMP;
        label.fontSize = 24;
        label.lineHeight = 32;
        label.color = new Color(199, 225, 248);
        node.getComponent(UITransform)!.setContentSize(width, height);
        label.string = text;
        return label;
    }

    // 克隆首页按钮并绑定当前页面的操作。
    private button(name: string, text: string, x: number, y: number, width: number, click: () => void): Label {
        const node = instantiate(this.m_template.node);
        node.name = name;
        node.parent = this.m_root;
        node.setPosition(x, y);
        node.getComponent(UITransform)!.setContentSize(width, 64);
        const label = node.getChildByName("Label")!.getComponent(Label)!;
        label.node.getComponent(UITransform)!.setContentSize(width - 12, 56);
        label.fontSize = 24;
        label.string = text;
        node.on(Button.EventType.CLICK, click);
        return label;
    }

    // 创建单行输入框，保留原始文本供提交前校验。
    private input(name: string, title: string, hint: string, y: number): EditBox {
        this.label(name + "Title", title, -234, y, 172).overflow = Label.Overflow.SHRINK;
        const node = new Node(name);
        node.layer = this.m_root.layer;
        node.setPosition(88, y);
        const rect = node.addComponent(UITransform);
        const input = node.addComponent(EditBox);
        input.inputMode = EditBox.InputMode.SINGLE_LINE;
        input.inputFlag = EditBox.InputFlag.DEFAULT;
        input.maxLength = -1;
        // 挂到活动场景前指定单行模式，确保浏览器用单行输入框初始化。
        node.parent = this.m_root;
        const sprite = node.getComponent(Sprite)!;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.color = new Color(42, 59, 85);
        input.backgroundImage = this.m_template.node.getComponent(Sprite)!.spriteFrame;
        for (const label of [input.textLabel!, input.placeholderLabel!]) {
            label.node.getComponent(UITransform)!.setAnchorPoint(0, 1);
            label.overflow = Label.Overflow.CLAMP;
            label.horizontalAlign = Label.HorizontalAlign.LEFT;
            label.verticalAlign = Label.VerticalAlign.CENTER;
            label.fontSize = 24;
            label.lineHeight = 32;
        }
        input.placeholderLabel!.color = new Color(157, 179, 209);
        input.placeholder = hint;
        rect.setContentSize(464, 56);
        return input;
    }

    // 重新进入只刷新读数，不触发登录或恢复开关默认值。
    public setVisible(visible: boolean, loggingIn: boolean): void {
        this.m_root.active = visible;
        if (!visible) return;
        this.m_loggingIn = loggingIn;
        this.refresh();
        this.m_result.string = this.status();
    }

    // 登录完成时只处理实际提交的存档，不读取待提交的输入值。
    public onLoginFinished(message: string): void {
        this.m_loggingIn = false;
        this.refresh();
        if (SaveManager.isCloudSaveEnabled) this.m_result.string = LoginService.isLoggedIn ? this.status() : message;
    }

    // 开关立即应用，登录由首页或同步按钮发起。
    private toggle(): void {
        SaveManager.setCloudSaveEnabled(!SaveManager.isCloudSaveEnabled);
        this.refresh();
        this.m_result.string = this.status();
    }

    // 根据登录快照和已确认的云端进度显示同步状态。
    private status(submitted = false): string {
        if (!SaveManager.isCloudSaveEnabled) return "云存档已关闭，使用本地存档。";
        const login = LoginService.currentLogin;
        if (!login) return "云存档已开启，等待登录。";
        if (login.stage === null || login.recordList === null) return "登录成功，部分存档不可用。";
        const stage = StageControl.getInstance();
        if (stage.getProgress() - stage.getCloudProgress()! > 50) return "本地已保存，超过服务器上传限制。";
        return submitted ? "本地已保存，已提交同步处理。" : "云存档加载完成。";
    }

    // 更新登录状态、云存档开关及两项本地读数。
    private refresh(): void {
        const login = LoginService.currentLogin;
        this.m_login.string = login ? `已登录 · ${login.playerID}` : this.m_loggingIn ? "正在登录" : "未登录";
        this.m_switch.string = SaveManager.isCloudSaveEnabled ? "云存档  ·  开启" : "云存档  ·  关闭";
        this.m_progress.string = `当前关卡    ${StageControl.getInstance().getProgress()}`;
        this.preview();
    }

    // 修改 Key 或 CustomKey 时预览，不写入默认值。
    private preview(): void {
        const key = this.m_key.string.trim();
        try {
            const value = key ? RecordControl.getInstance().getLocalValue(key, this.m_custom.string.trim()) : null;
            this.m_local.string = `本地 Record    ${value ?? "—"}`;
        } catch {
            this.m_local.string = "记录键名不符合协议";
        }
    }

    // 只提交日志输入，不触发登录或存档同步。
    private report(): void {
        const reason = this.m_reason.string.trim();
        if (!reason) { this.m_result.string = "请填写 Reason。"; return; }
        let data: unknown;
        try {
            data = JSON.parse(this.m_customData.string.trim() || "{}");
        } catch {
            this.m_result.string = "CustomData 必须是有效的 JSON。";
            return;
        }

        // 登录校验和警告由 Record 处理，页面只更新提示。
        doRecord(reason, this.m_customReason.string.trim(), data);
        this.m_result.string = LoginService.isLoggedIn ? "已发起日志请求，请在控制台查看 [doRecord]。" :
            this.m_loggingIn ? "正在登录，请稍后重试。" : "请先返回首页测试登录。";
    }

    // 同时校验两部分，输入非法时不写入另一部分。
    private submit(): void {
        const stage = this.m_stage.string.trim();
        const key = this.m_key.string.trim();
        const custom = this.m_custom.string.trim();
        const value = this.m_value.string.trim();
        const hasRecord = !!(key || custom || value);
        const progress = parseInteger(stage);
        const number = parseInteger(value);
        const result = this.m_result;
        if (!stage && !hasRecord) result.string = "请填写关卡进度或 Record。";
        else if (stage && (progress === null || progress < 1)) result.string = "关卡进度必须是 Int32 正整数。";
        else if (hasRecord && !key) result.string = "请填写 Key。";
        else if (hasRecord && number === null) result.string = "Value 必须是 Int32 整数。";
        else {
            const stages = StageControl.getInstance();
            const lower = progress !== null && progress < stages.getProgress();
            try {
                const record = hasRecord ? RecordControl.getInstance().getRecord(key, custom) : null;
                if (progress !== null) stages.setProgress(progress);
                record?.reset(0, number!);
            } catch (cause) {
                error("[CloudSaveTestPanel] 提交失败", cause);
                result.string = "提交失败，请检查记录键名和本地存储。";
                return;
            }
            const hint = lower ? "当前关卡进度更高，未修改。" : "";
            let message = "本地保存成功。";
            if (SaveManager.isCloudSaveEnabled) {
                if (!LoginService.isLoggedIn) {
                    this.m_loggingIn = true;
                    void this.m_ensureLogin();
                    message = "本地已保存，正在登录。";
                } else {
                    message = this.status(true);
                }
            }
            this.refresh();
            result.string = hint + (lower && !hasRecord ? "" : message);
        }
    }
}
