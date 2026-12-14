var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { CommandState } from "../common/Commands/CommandState.js";
import { CoreLog } from "../log/CoreLog.js";
import { AsyncLoadCommand } from "./LoadCommand.js";
// 复用异步加载命令的进度、失败和取消处理，仅在成功后公开结果。
export class ResultLoadCommand extends AsyncLoadCommand {
    // 登记步骤权重，并在首次调度时执行异步任务。
    constructor(m_category, m_name, m_label, weight, task) {
        super((_report, isCanceled) => __awaiter(this, void 0, void 0, function* () {
            if (isCanceled())
                return;
            CoreLog.log(m_category, `[${m_name}] 开始${m_label}。`);
            const result = yield task(isCanceled);
            if (!isCanceled())
                this.m_result = result;
        }), { weight, statusText: m_label, name: m_name });
        this.m_category = m_category;
        this.m_name = m_name;
        this.m_label = m_label;
    }
    // 获取已成功完成的当前批次结果。
    get result() {
        return this.state === CommandState.Succeeded ? this.m_result : undefined;
    }
    // 记录步骤完成状态。
    onLoadSucceeded() {
        CoreLog.log(this.m_category, `[${this.m_name}] ${this.m_label}完成。`);
    }
    // 记录失败阶段，不输出登录响应。
    onLoadFailed(error) {
        const code = error === null || error === void 0 ? void 0 : error.code;
        const reason = typeof code === "number" ? `code=${code}` : error instanceof Error ? error.name : "异常";
        CoreLog.warn(this.m_category, `[${this.m_name}] ${this.m_label}失败，${reason}。`);
    }
    // 取消任务并阻止迟到结果覆盖命令状态。
    onLoadCanceled() {
        super.onLoadCanceled();
        this.m_result = undefined;
        this.setProgress(0);
        CoreLog.log(this.m_category, `[${this.m_name}] ${this.m_label}已取消。`);
    }
}
