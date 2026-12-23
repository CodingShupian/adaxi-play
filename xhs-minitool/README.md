# 阿达西一起玩 · 小红书小工具版（xhs-minitool）

本目录是 **「阿达西一起玩」小红书离线 H5 小工具** 的独立源码与构建工程，与 `wechat-miniprogram/`（微信小程序版本）完全隔离维护。

## 目录结构

```text
xhs-minitool/
├── src/
│   ├── index.html             # 静态首屏 12 款游戏潮玩便当盒 + 外置 defer 经典脚本
│   └── assets/
│       ├── style.css          # Chrome 61 基线层 + Flex gap 行为检测增强层
│       ├── xhs-bridge.js      # 小红书端能力封装（getWindowInfo / vibrate / setKeepScreenOn / Storage）
│       └── app.js             # 12 款聚会游戏纯离线 H5 逻辑（ES2017，含谁是卧底词库管理）
├── scripts/
│   └── build_xhs.py           # 同步词库与图标 -> 静态合规审计 -> 打 ZIP -> 官方 audit_artifact 校验
├── build/                     # （.gitignore）构建输出目录（根目录直出 index.html）
└── dist/                      # （.gitignore）最终待上传 ZIP（adaxi-play-xhs.zip）
```

## 一键构建与校验

```bash
python3 xhs-minitool/scripts/build_xhs.py
```

脚本会自动完成：
1. 从根目录权威词库与题库生成 ES2017 经典脚本 `build/assets/data-bundle.js`；
2. 同步 12 款透明背景波普 PNG 图标至 `build/assets/icons/`；
3. 执行静态合规审计（CSP、Chrome 61 ES2017/CSS、禁用端能力扫描、Node 语法检查、相对路径校验）；
4. 将 `build/` 内容直接打包为 `xhs-minitool/dist/adaxi-play-xhs.zip`（顶层直出 `index.html`，无多余包裹目录）；
5. 运行小红书官方 `audit_artifact.py` 对产物目录与最终 `.zip` 做体积和结构审计。
