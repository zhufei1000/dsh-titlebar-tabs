# Changelog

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
