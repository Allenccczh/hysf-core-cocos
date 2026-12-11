import { register } from "node:module";

// 在 Node 测试进程中将对 "cc" 的导入重定向到本地替身模块。
register("./cc-mock-hooks.mjs", import.meta.url);
