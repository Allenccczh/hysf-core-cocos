# Hysf Core Cocos

面向 Cocos Creator 3.8.8 项目的共享平台识别和应用配置库。

## 安装

在 Cocos 项目根目录安装 Git tag。本地 Windows 仓库示例：

```powershell
npm install "git+file:///E:/work/hysf_client/HysfCoreDev_Cocos#v0.1.0"
```

团队接入时，使用共享 Git 仓库的 URL，并提交项目生成的 `package-lock.json`。`@dn-sdk/minigame@1.5.11` 会随包安装，其初始化由接入项目负责。

## 使用

```typescript
import { AppConfig, initConfig, PLATFORM_TYPE } from "@hysf/core-cocos";
import type { AppConfigItem } from "@hysf/core-cocos";

const app: AppConfigItem = { gameID: 1, name: "Example" };
AppConfig.register(app);
AppConfig.setCurrentGameID(app.gameID);

const { platform, configUrl } = initConfig((currentPlatform) => {
    return `https://example.com/config/${PLATFORM_TYPE[currentPlatform]}.json`;
});
```

## 构建

在包仓库根目录运行 `npm ci` 和 `npm run build`。Git 发布提交包含生成的 `dist`，供接入项目直接安装。
