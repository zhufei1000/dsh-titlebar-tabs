# dsh-titlebar-tabs

[![NPM Downloads](https://img.shields.io/npm/d18m/dsh-titlebar-tabs?logo=npm&logoColor=red&label=npm%20downloads)](https://www.npmjs.com/package/dsh-titlebar-tabs)
[![GitHub stars](https://img.shields.io/github/stars/zhufei1000/dsh-titlebar-tabs?style=social)](https://github.com/zhufei1000/dsh-titlebar-tabs)
[![dshfind](https://dshfind.com/api/badge/zhufei1000/dsh-titlebar-tabs)](https://dshfind.com/zh/plugins/zhufei1000/dsh-titlebar-tabs?ref=badge)

**简体中文** | [English](https://github.com/zhufei1000/dsh-titlebar-tabs/blob/main/README.en.md)

DeepSeek Harness 顶部会话标签条。开头一个「会话」标题，后面是当前相关的会话；五种状态一眼分开：

| 状态 | 图标 |
|---|---|
| 进行中 | ![蓝色鲸尾](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-running.svg) **蓝色 DeepSeek 鲸尾**（官方「深度求索中」同款），左右摆动 |
| 等你选择（审批 / 计划确认 / 提问） | ![黄色鲨鱼](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-answer.svg) **黄色鲨鱼** |
| 完成但出错 | ![红色鲨鱼](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-failed.svg) **红色鲨鱼** |
| 完成未读 | ![绿色鲨鱼](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-unread.svg) **绿色鲨鱼** |
| 已完成已读 | ![默认色鲨鱼](https://cdn.jsdelivr.net/gh/zhufei1000/dsh-titlebar-tabs@main/assets/state-read.svg) **默认色鲨鱼**（深色主题下即白色） |

**English:** A compact **Session tab strip for the DeepSeek Harness titlebar**. Five status icons — a running whale tail, an amber shark while waiting for you, plus red, green and default-colour sharks for failed, unread and read Sessions — make every Session readable at a glance. Running Sessions sort newest start first. Click a tab to jump to its Session and scroll the sidebar to match; use `>` and `∨` for overflow and history; selected long titles scroll in a marquee; tune caption, font, outline, tab counts, history and sidebar behaviour in Settings. Live npm downloads, GitHub Stars and dshfind badges sit in the settings card. Install with `dsh plugin --profile desktop add dsh-titlebar-tabs`. [Full English README →](https://github.com/zhufei1000/dsh-titlebar-tabs/blob/main/README.en.md)

顺序是「等你动手 > 在跑 > 出错 > 未读 > 已读」，在跑的按这一轮开始时间从晚到早排（越晚开始越靠前）。

- **放不下时按 `>`**：被藏起来的会话**一条条拉出来**（每条从 0 宽长到自己的宽度，逐条错开），
  再按一次收回；没有溢出时 `>` 不出现、不占位置。
- **末尾的 `∨`**：按组列出隐藏的会话——**放不下的会话**、过去 N 天（默认 2 天，可设 1–30）按
  **本地日历日**分组的、以及**本次启动里关闭**且可一键恢复的。点面板外面任意处收拢。
  关闭记录只在本次启动（页面加载）内有效：刷新或重启后清空，不再留在「已关闭的会话」里。
- **点标签就跳转**，并把**左侧栏滚到该会话**（尽量居中；分组折叠就先展开），一眼看清它属于哪个工作区。
  不想要这个行为可以在设置里关掉。
- **悬停**显示「标题 / 工作区 · 状态」；每个标签右侧 `×` 单独关闭，关掉的会话等它下一轮开跑会自动回到顶栏。
- **选中的标签**：标题显示不全时文字会持续向左滚动、循环展示（走马灯）；未选中的标签保持省略号。开了「减少动态效果」时不滚动，仍为省略号。
- **与左侧栏对齐**（Windows 桌面版）：标题右缘与首个标签左缘都落在左侧栏的右边界上，
  拖宽 / 折叠侧栏时跟着动；侧栏太窄或收起成轨道时自动退回普通排列。
- **设置**里可调：标题文案、标题颜色（默认状态绿）、字体大小（默认跟随应用：「会话状态」等标题跟随 DSH 设置里的字号大小，
  会话标签与左侧栏会话行同字体；也可选固定字号统一覆盖）、
  选中会话条的外框颜色（默认鲸尾蓝）、顶部显示几个（1–12）、已完成收录几个（0–20）、`∨` 回看几天、
  是否自动滚侧栏、是否让「等待选择」排在进行中之前。
- **插件信息**：详情页设置区块顶部有 npm downloads、GitHub Stars 和 dshfind 徽章，以及 GitHub 仓库、
  NPM 包页和「提交 PR」入口；标题旁的「欢迎提交 Issue / PR」直接打开 Issues。徽章计数实时拉取，
  取不到时显示 `—`，链接照常可用。README 顶部也有对应的三枚动态徽章。

细节（判据、排序、关闭语义、降级路径）：[docs/DETAIL.md](docs/DETAIL.md)。

## 安装

插件是一个 DSH bundle，装进桌面 profile：

```text
dsh plugin --profile desktop add dsh-titlebar-tabs
```

或直接从 GitHub 源码安装：

```text
dsh plugin --profile desktop add github:zhufei1000/dsh-titlebar-tabs
```

或从本地目录安装（开发时）：

```text
plugin_manager install_bundle  link:<本目录绝对路径>
```

本地开发**务必用 `link:` 而不是 `file:`**：`file:` 是拷贝，之后改文件不会进 profile。`link:` 建符号链接，
改文件即生效，客户端 HMR 会在 0.5 秒内推到已打开的页面。

装好后插件管理里会出现 **会话标签条** 一行，可随时开关。

## 文件

| 文件 | 作用 |
|---|---|
| `client.js` | 客户端半（单文件 bundle）：行模型、五态图标、标题条、`>` 展开器、`∨` 面板、设置区块、侧栏定位 |
| `index.js` | 宿主半：空实现，只占住插件的这一行 |
| `cordis.patch.yml` | bundle patch：插入一行 `dsh-titlebar-tabs` |
| `locale/*.json` | 插件管理页的标题、描述与详情页（zh / en） |
| `icon.svg` | 插件图标 |
| `docs/DETAIL.md` | 行为细节（也是插件详情页的内容） |
| `test/model.test.mjs` | 纯逻辑回归测试（23 条：排序 / 未读 / 出错 / 截断 / 关闭恢复 / 历史窗口 / 侧栏定位 / 坏数据） |
| `tools/harness/` | 渲染夹具：真 React + 真 client.js，headless 截图与交互断言（开发用，**不随包发布**） |

## 兼容

`engines.dsh >= 0.3.0-rc.1`。只用公开面：`sessions.list`、`uiSession.pendingInteractions`、
`uiSession.sessionStatus`（`running` / `completionUnread` / `completionFailed`）、
`uiWorkspace.openSession`、工作区注册表、`slots` 的注册与 `plugins.bundle.config` 设置区块，
以及 `@deepseek-ai/dsh-client-ui-primitives` 的 `FishLogo`（拿不到就回落成状态圆点）。
服务缺失时逐项降级，绝不拦着界面。宿主半无路由、无后台轮询。

## License

[MIT](LICENSE)

源码仓库：[github.com/zhufei1000/dsh-titlebar-tabs](https://github.com/zhufei1000/dsh-titlebar-tabs)
