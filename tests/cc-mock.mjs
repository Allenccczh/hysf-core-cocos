// 为 Node 单元测试提供可控的 Cocos Creator cc 模块替身。
export const sys = {
    platform: "DESKTOP_BROWSER",
    os: "Windows",
};

export const game = {
    frameRate: 60,
};

// 重置模拟的 Creator 运行时状态。
export function resetCcMock() {
    sys.platform = "DESKTOP_BROWSER";
    sys.os = "Windows";
    game.frameRate = 60;
}
