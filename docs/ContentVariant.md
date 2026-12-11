[返回包首页](<../README.md>)

# ContentVariant：网页内容变体预览

## 作用与边界

`ContentVariant` 用于在桌面浏览器（`WINDOWS`）和移动浏览器（`WEBMOBILE`）调试期间，临时覆盖业务内容层使用的 `gameID` 和 `PLATFORM_TYPE`，方便在同一份 Web 预览中验证不同马甲包或不同渠道的 UI、文案与玩法分支。

**边界限制**：

- 覆盖**仅影响 `ContentVariant.getGameID()`、`getPlatformType()` 和 `isVariant()` 的返回值**，不会改变 `PlatformManager.getInstance().getPlatform()` 选择的实际平台适配器，也不会修改 `AppConfig` 的已选状态。
- 在微信、抖音、快手、哔哩哔哩小游戏环境中，本地覆盖会自动失效，始终返回 `AppConfig.getGameID()` 与 `getRuntimePlatformType()` 的真实值。

## 覆盖优先级与解析规则

在桌面或移动浏览器中，按以下优先级从高到低生效（命中第一个有效值即停止）：

1. **代码赋值**：`ContentVariant.localContentGameID` / `ContentVariant.localContentPlatformType`（设为 `null` 清除）。
2. **URL 查询参数**：`contentGameID`、`contentPlatform`。
3. **浏览器 `localStorage`**：`hysf.contentGameID`、`hysf.contentPlatform`。
4. **实际运行值**：`AppConfig.getGameID()`、`getRuntimePlatformType()`。

### 解析规则

- `contentGameID`：转换为整数后必须为**正整数**（`> 0`），非法值会被忽略并回退到下一级。
- `contentPlatform`：忽略大小写以及空格、`-`、`_`，支持枚举数字及以下名称／简称：
  - `BYTEDANCE`：`bytedance`、`byte`、`douyin`、`tt`
  - `WECHAT`：`wechat`、`weixin`、`wx`
  - `BILIBILI`：`bilibili`、`bl`
  - `KUAISHOU`：`kuaishou`、`ks`
  - `WINDOWS`：`windows`、`desktop`、`editor`
  - `WEBMOBILE`：`webmobile`、`mobile`、`web`

## 最小使用示例

```typescript
import { ContentVariant, PLATFORM_TYPE } from "@hysf/core-cocos";

// 代码内临时指定预览变体（优先级高于 URL 与 localStorage）。
ContentVariant.localContentGameID = 4001;
ContentVariant.localContentPlatformType = PLATFORM_TYPE.WECHAT;

if (ContentVariant.isVariant(4001, PLATFORM_TYPE.WECHAT)) {
    // 展示 4001 微信马甲专属内容
}

// 清除代码覆盖后，自动回退到 URL 参数 -> localStorage -> 实际值。
ContentVariant.localContentGameID = null;
ContentVariant.localContentPlatformType = null;
```

也可直接在浏览器预览地址后附加查询参数，例如：

```text
http://localhost:7456/?contentGameID=4001&contentPlatform=douyin
```

## 公共 API 速查

| 入口 | 用途 |
| --- | --- |
| `ContentVariant.localContentGameID`（setter） | 设置或清除（`null`）代码级 `gameID` 覆盖 |
| `ContentVariant.localContentPlatformType`（setter） | 设置或清除（`null`）代码级渠道覆盖 |
| `ContentVariant.getGameID()` | 返回当前内容变体使用的 `gameID` |
| `ContentVariant.getPlatformType()` | 返回当前内容变体使用的 `PLATFORM_TYPE` |
| `ContentVariant.isVariant(gameID, platformType)` | 判断 `gameID` 与渠道是否同时匹配当前内容变体 |

## 生命周期、失败与排错

- **小游戏真机上 URL／`localStorage` 覆盖不生效**：属于预期设计，避免测试参数泄露到线上渠道包。
- **未选定 `AppConfig` 时调用 `getGameID()` 抛错**：当没有任何有效覆盖值且尚未调用 `AppConfig.setCurrentGameID()` 时，回退读取 `AppConfig.getGameID()` 会抛出异常。
- **`localStorage` 或 URL 解析受限时**：内部已用 `try/catch` 兜底，不会中断业务流程，自动继续回退到下一级。

## 关联文档

- [AppConfig 与 PlatformType](<AppConfig.md>)：真实 `gameID` 与平台识别规则。
- [Platform SDK](<Platform.md>)：实际平台适配器能力与调试模拟行为。
