# Hysf Core Cocos

面向 Cocos Creator 3.8.8 项目的共享平台识别和应用配置库。

## 安装

在 Cocos Creator 项目的根目录安装发布标签。

```powershell
npm install "git+https://github.com/Allenccczh/hysf-core-cocos.git#v0.1.0"
```

将项目生成或更新的 `package.json` 和 `package-lock.json` 一起提交。其他成员拉取项目后可以用 `npm ci` 安装锁定版本。`@dn-sdk/minigame@1.5.11` 会随包安装，其初始化由接入项目负责。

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

### 平台 SDK

初始化平台管理器并获取适配器。`getConfigUrl` 接收实际运行的平台，`onEvent` 接收适配器转发的原生通知。

```typescript
import { PlatformManager, PLATFORM_TYPE, SdkEvent } from "@hysf/core-cocos";

const manager = PlatformManager.getInstance();
const { configUrl } = manager.init({
    getConfigUrl: (platform) => `https://example.com/config/${PLATFORM_TYPE[platform]}.json`,
    onEvent: (event, payload) => {
        if (event === SdkEvent.CHECK_SCENE) {
            console.log(payload);
        }
    },
});
const sdk = manager.getPlatform();

if (sdk.autoLogin()) {
    void sdk.login().then((code) => {
        // 将原生登录码交给业务项目换取会话。
    }).catch(console.error);
}
```

广告和分享默认读取已选用的应用配置。Windows 和移动 Web 的激励广告回调模拟返回 `true`，供编辑器和浏览器调试。小游戏使用渠道原生 API。

### 内容预览

Windows 和移动 Web 可以覆盖预览所用的游戏和渠道。实际平台适配器仍由运行环境决定。

```typescript
import { ContentVariant, PLATFORM_TYPE } from "@hysf/core-cocos";

ContentVariant.localContentGameID = 4001;
ContentVariant.localContentPlatformType = PLATFORM_TYPE.WECHAT;
const isWechatPreview = ContentVariant.isVariant(4001, PLATFORM_TYPE.WECHAT);

ContentVariant.localContentGameID = null;
ContentVariant.localContentPlatformType = null;
```

覆盖优先级依次为代码赋值、URL 参数、浏览器存储和实际值。URL 参数为 `contentGameID`、`contentPlatform`，浏览器存储键为 `hysf.contentGameID`、`hysf.contentPlatform`。

## 构建

在包仓库根目录运行 `npm ci` 和 `npm run build`。Git 发布提交包含生成的 `dist`，供接入项目直接安装。
