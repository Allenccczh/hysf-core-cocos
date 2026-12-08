# Hysf Core Cocos 开发约定

## 项目范围

- 本项目是面向 Cocos Creator 3.8.8 的共享 npm 包 `@hysf/core-cocos`，通过 Git tag 安装。
- 源码位于 `src/`，公开接口由 `src/index.ts` 导出。保持现有接口和平台枚举值兼容，除非任务明确要求修改。
- 平台配置 URL、应用配置数据和小游戏 SDK 初始化由接入项目提供。`@dn-sdk/minigame` 的安装版本以 `package.json` 和 `package-lock.json` 为准。

## 企业编码规范

- 每次在本项目的新对话中编写、修改或审查代码前，若当前对话尚未提供适用的编码规范，先通过 MCP `hysf_knowledge_search` 查询企业编码规范。使用 `engineering` 领域，并在查询中注明 TypeScript 和当前任务涉及的主题。
- 将本次查询返回的适用条款用于当前任务。查询结果可在同一对话内复用，新对话按上述条件重新查询。

## 构建与验证

- 使用 `npm ci` 安装锁定依赖。修改源码后运行 `npm run build` 生成 `dist/` 中的 ESM 与 `.d.ts`，并将对应产物与源码改动一并检查。Git 发布提交包含 `dist/`。
- 修改公开接口、依赖或模块入口时，在空白 Creator 3.8.8 项目中按变更验证 npm 安装、TypeScript 导入、预览和 Web 构建。
