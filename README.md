# 阿达西一起玩（adaxi-play）

朋友聚会游戏大厅 —— 内置 **12 款线下聚会必玩游戏与万能小工具**，按平台拆分为 **微信小游戏版（Canvas 2D 正式过审主线）**、**微信小程序版** 与 **小红书小工具版** 三条独立交付线。

## 仓库目录结构

```text
adaxi-play/
├── wechat-minigame/        # 微信小游戏版（原生 Canvas 2D、12 款游戏、离线房间码、We分析埋点）
│   ├── game.js             # 小游戏入口与 Neo-Pop Bento 首页
│   ├── src/                # Canvas 2D UI 引擎、离线同种子编解码器、12 款游戏逻辑与埋点
│   ├── assets/icons/       # 12 张透明底 Pop 风格图标
│   ├── tests/              # 全量自动化 E2E 验收脚本（verify_minigame.py）
│   └── project.config.example.json
├── wechat-miniprogram/     # 微信小程序版（12 款游戏，含 4 款推理游戏云开发多人联机）
│   ├── miniprogram/        # 小程序前端分包源码
│   ├── cloudfunctions/     # 微信云开发房间联机云函数（roomAction）
│   ├── store-assets/       # 小程序图标素材
│   ├── tests/              # 自动化校验脚本（verify_mp.py）
│   └── project.config.example.json
├── xhs-minitool/           # 小红书小工具版（纯离线 H5 聚会大厅，与微信小游戏离线房间码互通）
├── src/                    # 共享词库（18 大分类 450 组词）与核心规则引擎 / H5 原型
├── styles/                 # 早期 H5 原型样式
├── scripts/                # 词库同步、波普图标生成与单文件构建脚本
├── tests/                  # 核心引擎单元测试
└── DESIGN.md               # 原始游戏与交互设计文档
```

## 内置 12 款聚会游戏与工具

- **推理与嘴炮**：谁是卧底、间谍危机（Spyfall）、狼人杀、阿瓦隆（微信小程序版均支持线下单屏 + 4 位房间号多人联机）
- **破冰与互动**：疯狂猜词（你比划我猜）、真心话大冒险、数字炸弹、禁忌词挑战（Taboo）
- **聚会万能工具**：聚会扑克牌、大话骰盅、聚会大转盘、手指轮盘

## 微信小程序本地配置（防泄露说明）

为避免公开仓库泄露个人 AppID 与云开发环境 ID，以下本地配置文件已加入 `.gitignore`：

1. 复制 `wechat-miniprogram/project.config.example.json` 为 `wechat-miniprogram/project.config.json`，并将 `"appid"` 改为你的小程序 AppID（仅体验单机模式可使用测试号）。
2. 如需启用微信云开发联机，复制 `wechat-miniprogram/miniprogram/config.local.example.js` 为 `wechat-miniprogram/miniprogram/config.local.js`，填入你的 `cloudEnvId`。
3. 在微信开发者工具中导入 `wechat-miniprogram/` 目录即可预览或上传。

更多说明请见 [wechat-minigame/README.md](./wechat-minigame/README.md)、[wechat-miniprogram/README.md](./wechat-miniprogram/README.md) 与 [xhs-minitool/README.md](./xhs-minitool/README.md)。
