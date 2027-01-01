# Changelog

## 0.6.3 — 2027-01-01

- 设置面板「插件信息」卡片显示当前版本，并检查 npm 上的最新版本；检测到新版本时显示「新版本已发布」更新链接。
- 统计信息缓存升级为 `v3`，以容纳最新版本字段；检查失败或离线时静默降级，不影响其他设置。

### English

- The Plugin info card in settings now shows the current version and checks the latest npm version, displaying an update link when a newer version is published.
- Bumped the stats cache to `v3` to hold the latest version; failed or offline checks degrade silently without affecting other settings.

## 0.6.2 — 2026-12-29

- 修复 Windows 非全屏时标题栏空白处无法拖动窗口：插件标签条根节点恢复可拖动区域，仅标签、分页按钮和菜单等交互控件设为 no-drag。
- 修复中英文标题的进行中会话标签宽度不一致：所有进行中标签统一按最大标签宽度排版，避免短中文标题比长英文标题明显更窄。

### English

- Fix window dragging from the blank titlebar area on non-maximized Windows windows: restore the drag region on the Windows chrome variant while keeping tabs, pager buttons and menus non-draggable.
- Fix running Session tabs having different widths for short Chinese titles and long English titles: all running tabs now use the maximum tab width.

## 0.6.1 — 2026-12-28

- **DSH 0.4.0-rc.1 适配**：`uiSession.sessionStatus` 的关联服务键优先使用新的 `uiSession:sessionStatus`（保留旧键兜底）；工作区快照优先读取官方 `workspaces.list`（保留 `uiWorkspace.workspaces.list` 兜底）；样式节点改由 `ctx.effect` 在插件卸载 / 热重载时清理，符合新版 Client 插件生命周期约定。

### English

- **DSH 0.4.0-rc.1 compatibility**: resolve the Session status sub-service with the new `uiSession:sessionStatus` key first, keeping the legacy dotted key as fallback; prefer the official `workspaces.list` snapshot, keeping `uiWorkspace.workspaces.list` as fallback; register the shared style node through `ctx.effect` so it is removed on plugin unload or hot reload, following the current Client plugin lifecycle.

## 0.6.0 — 2026-12-25

- **置顶会话**：悬停标签时状态图标变为图钉按钮，点击即可置顶 / 取消置顶；已置顶的已读会话排在未读之后、普通已读之前，分割线在前、较大的空心图钉在后，标签内保留小实心图钉；图钉与分割线共用中性分割线颜色并跟随 DSH 主题，不受已完成上限与已读分页影响；置顶状态保存在 `localStorage` 并跨窗口同步。
- 修复没有进行中 / 未读等优先标签时，置顶分组的分割线图标不显示的问题。

### English

- **Pinned Sessions**: hovering a tab turns its status icon into a pin button; click to pin or unpin without opening the Session. Pinned read Sessions sit after unread and before ordinary read Sessions, with the divider line first and a larger outlined pin after it, while the tab keeps a small filled pin. Pins and dividers share the neutral divider colour and follow the DSH theme; pinned Sessions are exempt from the finished limit and read paging. Pin state is stored in `localStorage` and synced across windows.
- Fix the pinned-group divider icon disappearing when there are no running, unread or other priority tabs.

## 0.5.2 — 2026-12-23

### 中文

- **进行中状态更明显**：保留蓝色鲸尾左右摆动，在运行中标签的底部增加一条内嵌的流动蓝线（透明底、只有一段蓝色渐变高光循环滑过）；只动 `transform`，不改变标签宽度，减少动态效果时保留静态淡蓝线。
- **修复鲸尾/蓝线跳相位**：运行中动画的负 `animation-delay` 改为脚本加载时固定一次，避免宿主每次刷新列表重算相位导致动画忽然重置。
- **稳定性与性能**：样式表改为向 document.head 注入单份共享节点（原来标签条两个变体和设置面板各渲染一份）；订阅重算用微任务合并；走马灯 ResizeObserver 不再随每次快照重建；修复语言切换不刷新、设置页卸载时中止请求误触发 30 秒退避、分页冻结宽度残留到已读标签、回退圆点缺少失败/已读配色、普通对象状态表漏识别进行中、未读记账表清理与 `revealLog` 无上限等小问题。
- **配置 schema 版本**：配置写入 `schemaVersion: 1`；旧版无版本配置首次读取时迁移并写回一次，旧默认绿 `#22c55e` 迁移为中性默认色，之后用户主动重新选择 `#22c55e` 不再被改掉。

### English

- **Clearer running state**: keep the blue whale tail swishing and add a flowing blue line along the bottom of running tabs (transparent base with a travelling blue highlight); only `transform` moves, so tab widths stay stable, and reduced-motion keeps a static faint blue line.
- **Fix animation phase jumps**: running animations now compute their negative `animation-delay` once at script load, instead of recalculating on every host list refresh and restarting the timeline.
- **Stability and performance**: inject one shared stylesheet node into document.head instead of one per tab-bar variant and settings panel; coalesce subscription recomputes in a microtask; stop rebuilding the marquee ResizeObserver on every snapshot; fix locale-switch refresh, settings unmount abort triggering a 30s backoff, frozen paging widths leaking onto read tabs, fallback dot colours, plain-object status tables, stale unread bookkeeping and an unbounded `revealLog`.
- **Config schema version**: configs now carry `schemaVersion: 1`. Legacy configs without it are migrated and written back once; the old default green `#22c55e` migrates to the neutral default, and an explicit green choice made afterward is preserved.

## 0.5.1 — 2026-12-23

### 中文

- **标题与分割线视觉收敛**：开头标题改用主题次级文字色和更紧凑的字号；标题后的提示线与已读分割线改为中性短胶囊，不再使用状态绿，也不再跟随标题自定义色。旧版默认绿会在读取配置时自动迁移，其他自定义颜色保留。
- **设置文案**：标题颜色改为「标题文字颜色」，说明默认跟随主题、分割线保持中性；字号说明同步改为标题自动缩放到 11–14px。

### English

- **Quieter caption and dividers**: the caption now uses the theme’s secondary label colour at a compact size; its tail line and the read divider are neutral short capsules instead of state green and no longer follow the caption colour. The old default green migrates automatically while other custom colours are preserved.
- **Settings copy**: caption colour is now "Caption text color", explaining that the neutral divider does not follow it and the caption scales to 11–14 px.

## 0.5.0 — 2026-12-22

### 中文

#### 新增

- **已读分割线**：第一条「已完成且已读」会话前面增加一条与标题同色的竖线，已完成未读与已读从此一眼分开。
- **已读组分页**：`<` / `>` 变成左右滑条，而不是展开器。每按一次只移动一格；`<` 出现在分割线旁，`>` 在已读组末尾；第一页 / 最后一页不显示对应箭头。
- **优先标签固定**：进行中、等待选择、出错、未读始终留在标签条上；分页只作用于已完成且已读组，不会因为翻页把正在跑或未读的会话藏掉。
- **优先标签宽度冻结**：第一次翻页前锁定优先标签的实际宽度，翻页时不再被 flex 重新分配拉宽或压窄；窗口本身缩放时才重新适配。
- **平滑翻页**：移除了旧版从 0 宽度撑开的标签入场动画，改为按方向滑入 + 淡入；减少动态效果时自动关闭。
- **标签预算**：设置项改为「标签条显示数量（优先标签始终保留）」；优先标签先占位，剩余名额给已读组分页，至少显示 1 条已读会话。

#### 工程与验证

- 客户端拆分为 `src/` 源片段，新增 `scripts/build-client.mjs`、`build:check` 和浏览器冒烟测试夹具。
- 纯逻辑测试 **25 / 25**，真实浏览器测试 **3 / 3**；覆盖键盘可达性、布局重连、分页方向、分割线颜色、优先标签标题与宽度稳定。
- `npm run build:check`、`npm pack --dry-run`、`git diff --check` 均通过。

#### 安装 / 升级

```bash
dsh plugin --profile desktop add dsh-titlebar-tabs@0.5.0
```

### English

#### Added

- **Read divider**: a caption-coloured vertical rule now separates completed-and-read Sessions from the rest of the strip.
- **Read-group paging**: `<` / `>` are pager buttons instead of an expander. Each press moves one Session; `<` sits beside the divider, `>` at the end of the read group, and the arrows disappear at the first / last page.
- **Priority tabs stay put**: running, waiting, failed and unread Sessions never leave the bar when paging; only the completed-and-read group moves.
- **Frozen priority widths**: priority tab widths are measured and locked before the first page change, so paging cannot stretch or squeeze them; they are re-measured only when the window itself resizes.
- **Smooth paging**: the old zero-width entrance animation is gone; read pages slide and fade in by direction, and respect reduced-motion preferences.
- **Tab budget setting**: "Tab budget (priority tabs always kept)" reserves space for priority tabs first and gives the remaining slots to the read group, showing at least one read Session.

#### Engineering and verification

- The client is split into `src/` fragments with `scripts/build-client.mjs`, `build:check` and a browser smoke harness.
- **25 / 25** pure-logic tests and **3 / 3** real-browser tests pass; they cover keyboard access, layout reconnection, paging direction, divider colour, priority-tab titles and width stability.
- `npm run build:check`, `npm pack --dry-run` and `git diff --check` pass.

#### Install / upgrade

```bash
dsh plugin --profile desktop add dsh-titlebar-tabs@0.5.0
```
