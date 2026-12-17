/**
 * dsh-titlebar-tabs —— 客户端半（浏览器 bundle）
 *
 * 协议：DSH 的客户端模块系统用 classic `<script>` 加载本文件，脚本执行时只做一件事——
 * 把自己注册进 `window.__ModuleLoader__`：
 *
 *   window.__ModuleLoader__.load({ id: '<包名>', factory: (require) => exports })
 *
 * 工厂在首次 require 时物化，并作为 Cordis 插件激活（apply + inject）。
 * 所以这里不能出现 `import` / `export`，也不能依赖包外的相对路径。
 *
 * ## 数据流
 *
 *   sessions.list ─────────────┐
 *   uiSession.pendingInteractions ─┼─▶ recompute() ─▶ 行模型（排序 / 分组 / 截断）─▶ store
 *   workspaces.list（归档集合）──┘                                    │
 *                                                              React useSyncExternalStore
 *                                                                     ▼
 *                                             顶部标签条（标题栏 / 会话顶栏两种变体）
 *
 * ## 五个状态与五个图标
 *
 * | 状态 | 判据 | 图标 |
 * |---|---|---|
 * | `running` 进行中 | `sessionStatus.running` 或行上的 `row.running` | 蓝色鲸鱼尾巴，左右摆（官方「深度求索中」同款） |
 * | `answer` 等你选择 | `uiSession.pendingInteractions` 里这条会话有值 | 黄色鲨鱼 |
 * | `failed` 出错 | `sessionStatus.completionFailed` | 红色鲨鱼 |
 * | `unread` 完成未读 | `sessionStatus.completionUnread` 或本地运行边沿记账 | 绿色鲨鱼 |
 * | `read` 已读 | 其余（有内容、没在跑、不待交互、没出错） | 默认色鲨鱼 |
 *
 * 排序见 {@link compareRows}：进行中永远排在最前，按「这轮对话开始时间」从晚到早排（越晚开始越靠前）。
 *
 * 关闭与恢复：`closedAt[sessionId]` 只记在本次启动（页面加载）的内存里；只有当这一轮对话的
 * 起始时间**晚于**关闭时刻（= 关闭之后又开跑了一轮）时，标签才会自己回到顶栏。这样关掉一个
 * 正在跑的会话不会让它立刻复活，而下一轮开工时它又会出现。关闭记录不落盘，刷新 / 重启后清空。
 *
 * 任何异常都只记日志：标签条绝不应当影响 DSH 本身。
 *
 * @module dsh-titlebar-tabs/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-titlebar-tabs',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    /**
     * DSH 自己的状态原子（`StateDot` 里含原生转圈）。
     *
     * 拿到就用它——转圈的手感、相位、深浅色处理都跟侧栏/工具行完全一致，用户看到的是同一个
     * 加载图标，不是「仿的」。拿不到（别的版本没导出 / 模块没加载）就回落到下面自带的实现，
     * 那份是照它的几何与 1.5s 周期写的，只是没有共享相位时钟。
     */
    const NativePrimitives = (() => {
      try {
        return require('@deepseek-ai/dsh-client-ui-primitives')
      } catch (error) {
        console.warn('[dsh-titlebar-tabs] 原生图标原子不可用，回落到自带图标', error)
        return null
      }
    })()
    /**
     * 原生鱼形 `FishLogo`（DS 的鲨鱼标志）。
     *
     * 它内部就是 `<path fill="currentColor">`，所以外层给 `color` 就能染色：
     * 未读用状态绿，已读用主题的默认前景色（深色主题下即白色），一处图形两种状态。
     */
    const NativeFishLogo = typeof NativePrimitives?.FishLogo === 'function' ? NativePrimitives.FishLogo : null

    /**
     * 全局相位：所有转圈都踩同一个 1.5s 的节拍。
     * 原生实现内部有相位时钟；回落实现用负的 `animation-delay` 对齐到同一个节拍，
     * 这样后出现的图标不会从 0° 单独起步，看起来才像「同一套 UI」。
     */
    const SPINNER_PERIOD_MS = 1500
    const spinnerPhaseMs = () => {
      try {
        const now = typeof performance === 'object' && typeof performance?.now === 'function'
          ? performance.now()
          : Date.now()
        return -(Math.round(now) % SPINNER_PERIOD_MS)
      } catch {
        return 0
      }
    }

    /** 插件 id：locale 命名空间、日志标签、localStorage 键前缀都用它。 */
    const NS = 'dsh-titlebar-tabs'
    /** 配置存储键。 */
    const CONFIG_KEY = 'dsh-titlebar-tabs:config'
    /** 「已关闭标签」只保留在本次启动的内存里，最多留多少条（防止无限增长）。 */
    const CLOSED_LIMIT = 200
    /** 插件仓库、Issue / PR、npm 包页：设置面板里给用户直接点。 */
    const REPO_URL = 'https://github.com/zhufei1000/dsh-titlebar-tabs'
    const ISSUES_URL = `${REPO_URL}/issues`
    const PULLS_URL = `${REPO_URL}/pulls`
    const NPM_URL = 'https://www.npmjs.com/package/dsh-titlebar-tabs'
    /** 徽章实时数据源（都允许跨域 GET；取不到时徽章只显示占位值，链接照常可点）。 */
    const NPM_DOWNLOADS_API = 'https://api.npmjs.org/downloads/point/last-month/dsh-titlebar-tabs'
    const GITHUB_API = 'https://api.github.com/repos/zhufei1000/dsh-titlebar-tabs'

    /** 顶部默认显示多少个标签。 */
    const DEFAULT_VISIBLE_TABS = 6
    /** 标签数设置的下限 / 上限。 */
    const MIN_VISIBLE_TABS = 1
    const MAX_VISIBLE_TABS = 12
    /** 「已完成」会话默认收录多少个。 */
    const DEFAULT_DONE_LIMIT = 12
    /** 已完成收录数的下限 / 上限。 */
    const MIN_DONE_LIMIT = 0
    const MAX_DONE_LIMIT = 20
    /** 「过去的对话」默认回看几天。 */
    const DEFAULT_HISTORY_DAYS = 2
    /** 回看天数的下限 / 上限。 */
    const MIN_HISTORY_DAYS = 1
    const MAX_HISTORY_DAYS = 30
    /** 一天有多少毫秒。 */
    const DAY_MS = 24 * 60 * 60 * 1000
    /**
     * 顶栏最前面的标题选项（存 id，显示时再翻译）。
     *
     * 默认 `sessions`（会话）而不是 `status`（会话状态）：这条标签主要用来**在会话之间
     * 切换**，状态只是附带信息；叫「会话」也跟左侧栏用同一个词，眼睛不用学第二套说法。
     */
    const CAPTION_CHOICES = Object.freeze(['sessions', 'status', 'chat', 'none'])
    /** 标题默认颜色：状态绿（与 `--dsw-static-green-500` 相同）。 */
    const DEFAULT_CAPTION_COLOR = '#22c55e'
    /** 选中会话条默认外框颜色：鲸尾蓝（与 `--dsw-static-deepseek-500` 相同）。 */
    const DEFAULT_ACTIVE_COLOR = '#4176e6'
    /** 字体大小「跟随应用」的取值：0 表示不覆盖，继承宿主字号。 */
    const FONT_SIZE_FOLLOW = 0
    /** 自定义字号的允许范围（px）。 */
    const MIN_FONT_SIZE = 9
    const MAX_FONT_SIZE = 20

    // ── 文案（单一来源；插件管理页的标题另见 locale/*.json） ──────────────────
    const STRINGS = {
      zh: {
        'a11y.bar': '会话标签条',
        'a11y.tab': '{title}，{state}',
        'a11y.caption': '会话标题',
        'caption.sessions': '会话',
        'caption.status': '会话状态',
        'caption.chat': '对话',
        'caption.none': '',
        'state.running': '进行中',
        'state.answer': '等待选择',
        'state.failed': '已完成，出错',
        'state.unread': '已完成，未读',
        'state.read': '已完成',
        'menu.more': '显示被隐藏的会话',
        'menu.less': '收起被拉出来的会话',
        'menu.overflow': '放不下的会话',
        'menu.history': '过去的会话',
        'menu.historyTitle': '展开过去 {n} 天的会话',
        'history.empty': '过去 {n} 天没有更多会话',
        'history.today': '今天',
        'history.yesterday': '昨天',
        'history.date': '{m} 月 {d} 日',
        'menu.closed': '已关闭的会话',
        'menu.empty': '没有隐藏的会话',
        'menu.restore': '恢复',
        'menu.restoreTitle': '把这个会话放回顶部标签条',
        'tab.close': '关闭这个标签',
        'tab.closeTitle': '从顶部栏移除（会话本身不受影响）',
        'cfg.title': '会话标签条',
        'cfg.about': '插件信息',
        'cfg.aboutHint': '欢迎提交 Issue / PR',
        'cfg.repo': 'GitHub',
        'cfg.npm': 'NPM',
        'cfg.pr': '提交 PR',
        'cfg.prValue': '打开 GitHub Pull requests',
        'cfg.badgeNpm': 'npm downloads',
        'cfg.badgeNpmTitle': 'npm 最近 30 天下载量',
        'cfg.badgeStars': 'Stars',
        'cfg.badgeStarsTitle': 'GitHub 仓库星数',
        'cfg.dshfind': 'dshfind',
        'cfg.dshfindValue': '插件页',
        'cfg.dshfindUrl': 'https://dshfind.com/zh/plugins/zhufei1000/dsh-titlebar-tabs',
        'cfg.caption': '标签条开头的标题',
        'cfg.captionHint': '留空或选「不显示」就没有标题，标签直接从最左边开始。',
        'cfg.captionNone': '不显示',
        'cfg.visible': '顶部同时显示的标签数',
        'cfg.visibleHint': '超出这个数量的会话收进最小化按钮左侧的 > 面板。',
        'cfg.done': '「已完成」最多收录',
        'cfg.doneHint': '只影响顶栏显示；设成 0 就只显示进行中与等待选择的会话。',
        'cfg.history': '∨ 里回看几天',
        'cfg.historyHint': '展开过去的对话时，列出最近这么多天内更新过的会话。',
        'cfg.days': '{n} 天',
        'cfg.follow': '点标签时把左侧栏滚到该会话',
        'cfg.followHint': '会话行尽量落在侧栏中间，连带它所属的工作区分组一起进视野；分组是折叠的就先展开。',
        'cfg.attention': '让「等待选择」排在进行中之前',
        'cfg.attentionHint': '默认进行中的会话永远在最前，按开始时间从晚到早排（最近开始的在最左）。',
        'cfg.unit': '{n} 个',
        'cfg.captionColor': '开头标题的颜色',
        'cfg.captionColorHint': '默认是状态绿；点色块可以自己挑一个颜色，标题后面的竖线跟着变色。',
        'cfg.fontSize': '字体大小',
        'cfg.fontSizeHint': '默认跟随应用：「会话状态」等标题跟随 DSH 设置里的字号大小，会话标签的字体与左侧栏会话行一致（14 px）；也可以选一个固定字号统一覆盖。',
        'cfg.fontSizeFollow': '跟随应用',
        'cfg.px': '{n} px',
        'cfg.activeColor': '选中会话条的外框颜色',
        'cfg.activeColorHint': '默认是鲸尾蓝；作用于当前打开的那一格会话标签的外框与光圈。',
        'cfg.reset': '恢复默认',
        'cfg.resetTitle': '恢复默认颜色',
      },
      en: {
        'a11y.bar': 'Session tabs',
        'a11y.tab': '{title}, {state}',
        'a11y.caption': 'Session tabs caption',
        'caption.sessions': 'Sessions',
        'caption.status': 'Session status',
        'caption.chat': 'Chats',
        'caption.none': '',
        'state.running': 'Running',
        'state.answer': 'Needs your choice',
        'state.failed': 'Done with an error',
        'state.unread': 'Done, unread',
        'state.read': 'Done',
        'menu.more': 'Show hidden Sessions',
        'menu.less': 'Push the pulled-out Sessions back',
        'menu.overflow': 'No room on the bar',
        'menu.history': 'Past Sessions',
        'menu.historyTitle': 'Expand the last {n} days of Sessions',
        'history.empty': 'No other Sessions in the last {n} days',
        'history.today': 'Today',
        'history.yesterday': 'Yesterday',
        'history.date': '{m}/{d}',
        'menu.closed': 'Closed tabs',
        'menu.empty': 'Nothing hidden',
        'menu.restore': 'Restore',
        'menu.restoreTitle': 'Put this Session back on the bar',
        'tab.close': 'Close this tab',
        'tab.closeTitle': 'Remove from the bar (the Session itself is untouched)',
        'cfg.title': 'Session tabs',
        'cfg.about': 'Plugin info',
        'cfg.aboutHint': 'Issues and PRs welcome',
        'cfg.repo': 'GitHub',
        'cfg.npm': 'NPM',
        'cfg.pr': 'Pull requests',
        'cfg.prValue': 'Open GitHub pull requests',
        'cfg.badgeNpm': 'npm downloads',
        'cfg.badgeNpmTitle': 'npm downloads in the last 30 days',
        'cfg.badgeStars': 'Stars',
        'cfg.badgeStarsTitle': 'GitHub stars',
        'cfg.dshfind': 'dshfind',
        'cfg.dshfindValue': 'Plugin page',
        'cfg.dshfindUrl': 'https://dshfind.com/en/plugins/zhufei1000/dsh-titlebar-tabs',
        'cfg.caption': 'Caption at the start of the bar',
        'cfg.captionHint': 'Leave it empty to start the tabs at the very left.',
        'cfg.captionNone': 'Hidden',
        'cfg.visible': 'Tabs kept visible',
        'cfg.visibleHint': 'Anything beyond this collapses into the > panel beside the minimize button.',
        'cfg.done': 'Finished Sessions listed',
        'cfg.doneHint': 'Display only; 0 leaves just running and waiting Sessions on the bar.',
        'cfg.history': 'Days kept in the ∨ menu',
        'cfg.historyHint': 'The past-Session menu lists Sessions updated within this many days.',
        'cfg.days': '{n} days',
        'cfg.follow': 'Scroll the sidebar to the Session you click',
        'cfg.followHint': 'The row lands near the middle of the sidebar, bringing its workspace heading into view; a collapsed group is expanded first.',
        'cfg.attention': 'Put "needs your choice" ahead of running',
        'cfg.attentionHint': 'By default running Sessions come first, newest start first (most recently started on the left).',
        'cfg.unit': '{n}',
        'cfg.captionColor': 'Caption color',
        'cfg.captionColorHint': 'State green by default; click the swatch to pick your own color. The divider follows it.',
        'cfg.fontSize': 'Font size',
        'cfg.fontSizeHint': 'Follows the app by default: the caption uses DSH\'s Font size setting, while Session tabs match the left sidebar\'s Session rows (14 px). Pick a fixed size to override both.',
        'cfg.fontSizeFollow': 'Follow app',
        'cfg.px': '{n} px',
        'cfg.activeColor': 'Selected tab outline color',
        'cfg.activeColorHint': 'Whale-tail blue by default; colors the outline and halo of the currently open Session tab.',
        'cfg.reset': 'Reset',
        'cfg.resetTitle': 'Restore the default color',
      },
    }

    /**
     * 取一份词典的翻译函数。
     * @param {string} lang 语言 id（`zh` / `zh-CN` / `en` …）。
     * @returns {(key: string, vars?: object) => string} 翻译函数。
     */
    function translatorOf(lang) {
      const dict = String(lang || '').toLowerCase().startsWith('zh') ? STRINGS.zh : STRINGS.en
      return (key, vars) => {
        const text = Object.hasOwn(dict, key) ? dict[key] : key
        if (vars === undefined) return text
        return text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole))
      }
    }

    // ── 状态 ──────────────────────────────────────────────────────────────────

    /**
     * 五个状态；顺序即默认显示顺序：
     * 进行中 → 等待选择 → 出错 → 已完成未读 → 已完成已读。
     */
    const STATE_RUNNING = 'running'
    const STATE_ANSWER = 'answer'
    const STATE_FAILED = 'failed'
    const STATE_UNREAD = 'unread'
    const STATE_READ = 'read'

    /**
     * 状态 → 分组序号（越小越靠前）。
     * @param {string} state 状态。
     * @param {boolean} attentionFirst 是否让「等待选择」插到进行中之前。
     * @returns {number} 分组序号。
     */
    function groupOf(state, attentionFirst) {
      if (state === STATE_ANSWER) return attentionFirst ? 0 : 1
      if (state === STATE_RUNNING) return attentionFirst ? 1 : 0
      if (state === STATE_FAILED) return 2
      if (state === STATE_UNREAD) return 3
      return 4
    }

    /**
     * 会话是否在跑：**两处都认**。
     *
     * `sessions.list` 行上的 `running` 只是「询问时带上 ids 的那些行」的展示兜底，
     * 不传 ids 时它可能根本没有这个字段；权威来源是 `uiSession.sessionStatus` 的 `running`
     * （宿主机收到事件后维护的）。只认前者会漏掉所有进行中的会话——这正是「蓝色没实装」的原因。
     * @param {object|undefined} row 列表行。
     * @param {object|undefined} status 状态表里的这一条。
     * @returns {boolean} 是否在跑。
     */
    function runningOf(row, status) {
      return row?.running === true || status?.running === true
    }

    /**
     * 会话标题：displayTitle → title → id。
     * @param {object} row 会话行。
     * @returns {string} 标题。
     */
    function titleOf(row) {
      const display = typeof row?.displayTitle === 'string' ? row.displayTitle.trim() : ''
      if (display !== '') return display
      const title = typeof row?.title === 'string' ? row.title.trim() : ''
      if (title !== '') return title
      return typeof row?.id === 'string' && row.id !== '' ? row.id : '—'
    }

    /**
     * 是不是「Map 形状」：有 `get` 与 `has`。
     *
     * 刻意不用 `instanceof Map`：测试在 vm 的独立 realm 里跑，跨 realm 的 `instanceof`
     * 会假，页面上同一个 realm 时它又是多余的。鸭子类型两边都对。
     * @param {unknown} value 被检查的值。
     * @returns {boolean} 是否 Map 形状。
     */
    function isMapLike(value) {
      return value !== null
        && typeof value === 'object'
        && typeof value.get === 'function'
        && typeof value.has === 'function'
    }

    /**
     * 安全读一个可能不存在的成员（尤其是 Cordis 的子服务，例如 `uiSession.sessionStatus`）。
     *
     * 子服务在 Cordis 里是 `ctx.<owner>.<member>` 的代理：成员没装/没就绪时，**属性访问本身
     * 就可能抛**，而不是返回 undefined。`obj?.member` 挡不住这种抛——它只挡 null。
     * 一旦这种抛发生在 apply 里，整段注册就废了：槽位根本没注册，界面上什么都不出现，
     * 只有控制台里一行日志。所以凡是「可选」的成员，一律走这个函数。
     * @param {unknown} owner 宿主对象。
     * @param {string} key 成员名。
     * @returns {unknown} 成员值；不可读时 undefined。
     */
    function safeRead(owner, key) {
      try {
        if (owner === null || owner === undefined) return undefined
        return owner[key]
      } catch {
        return undefined
      }
    }

    /**
     * 从 Map / 普通对象里按 id 取值（`pendingInteractions` 是 Map，测试里也接受对象）。
     * @param {unknown} container Map 或对象。
     * @param {string} id 会话 id。
     * @returns {unknown} 值；没有时 undefined。
     */
    function lookup(container, id) {
      if (isMapLike(container)) return container.get(id)
      if (container !== null && typeof container === 'object' && Object.hasOwn(container, id)) return container[id]
      return undefined
    }

    /**
     * 判断会话是否已归档（归档是「收起来」，不该继续出现在顶栏）。
     * @param {unknown} archived 归档集合（数组 / Set / 对象）。
     * @param {string} id 会话 id。
     * @returns {boolean} 是否已归档。
     */
    function isArchived(archived, id) {
      if (archived === null || archived === undefined) return false
      if (Array.isArray(archived)) return archived.includes(id)
      if (typeof archived === 'object' && typeof archived.has === 'function') return archived.has(id)
      if (typeof archived !== 'object') return false
      const value = archived[id]
      return value !== undefined && value !== null && value !== false
    }

    /**
     * 本地记账里有没有这个会话（Set / Map / 普通对象都认）。
     * @param {unknown} ledger 记账表。
     * @param {string} id 会话 id。
     * @returns {boolean} 是否标记过。
     */
    function isMarked(ledger, id) {
      if (ledger === null || ledger === undefined) return false
      if (typeof ledger === 'object' && typeof ledger.has === 'function') return ledger.has(id)
      if (typeof ledger === 'object' && Object.hasOwn(ledger, id)) return ledger[id] !== false
      return false
    }

    /**
     * 归一化配置：任何坏值都回落到默认值，渲染层不必重复校验。
     * @param {unknown} value 读到的原始 JSON。
     * @returns {{caption: string, captionColor: string, fontSize: number, activeColor: string, visibleTabs: number, doneLimit: number, historyDays: number, followSidebar: boolean, attentionFirst: boolean}} 归一化配置。
     */
    function normalizeConfig(value) {
      const source = value !== null && typeof value === 'object' ? value : {}
      const clamp = (raw, min, max, fallback) => {
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback
        return Math.min(max, Math.max(min, Math.floor(raw)))
      }
      /** 只接受 #rgb / #rrggbb；别的颜色写法或坏值一律回落到默认色。 */
      const normalizeColor = (raw, fallback) => {
        if (typeof raw !== 'string') return fallback
        const text = raw.trim().toLowerCase()
        if (/^#[0-9a-f]{6}$/.test(text)) return text
        if (/^#[0-9a-f]{3}$/.test(text)) {
          return `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`
        }
        return fallback
      }
      const caption = typeof source.caption === 'string' && CAPTION_CHOICES.includes(source.caption)
        ? source.caption
        : CAPTION_CHOICES[0]
      // 0 = 跟随应用；正数夹进允许的字号范围；字符串 / 负数 / 空值都回落成跟随应用。
      const fontSize = typeof source.fontSize === 'number' && Number.isFinite(source.fontSize) && source.fontSize > 0
        ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.floor(source.fontSize)))
        : FONT_SIZE_FOLLOW
      return {
        caption,
        captionColor: normalizeColor(source.captionColor, DEFAULT_CAPTION_COLOR),
        fontSize,
        activeColor: normalizeColor(source.activeColor, DEFAULT_ACTIVE_COLOR),
        visibleTabs: clamp(source.visibleTabs, MIN_VISIBLE_TABS, MAX_VISIBLE_TABS, DEFAULT_VISIBLE_TABS),
        doneLimit: clamp(source.doneLimit, MIN_DONE_LIMIT, MAX_DONE_LIMIT, DEFAULT_DONE_LIMIT),
        historyDays: clamp(source.historyDays, MIN_HISTORY_DAYS, MAX_HISTORY_DAYS, DEFAULT_HISTORY_DAYS),
        // 默认开：点了标签就该看见它在侧栏的哪儿。
        followSidebar: source.followSidebar !== false,
        attentionFirst: source.attentionFirst === true,
      }
    }

    /**
     * 会话 → 工作区标题。
     *
     * 会话行上只有 `cwd`（目录路径），用户看得懂的名字在工作区注册表里：`WorkspaceView`
     * 的 `title`（比如「默认工作区」）+ `sessionIds`。拿不到注册表时回落到 `cwd` 的末段。
     * @param {unknown} workspaceItems `workspaces.list` 快照的 `items`。
     * @returns {(row: object) => string} 查询函数（永远返回字符串，可能是空串）。
     */
    function workspaceIndexOf(workspaceItems) {
      const bySession = new Map()
      if (Array.isArray(workspaceItems)) {
        for (const workspace of workspaceItems) {
          const title = typeof workspace?.title === 'string' ? workspace.title.trim() : ''
          if (title === '' || !Array.isArray(workspace?.sessionIds)) continue
          for (const sessionId of workspace.sessionIds) {
            if (typeof sessionId === 'string' && sessionId !== '' && !bySession.has(sessionId)) {
              bySession.set(sessionId, title)
            }
          }
        }
      }
      return (row) => {
        const known = typeof row?.id === 'string' ? bySession.get(row.id) : undefined
        if (known !== undefined) return known
        const cwd = typeof row?.cwd === 'string' ? row.cwd.replace(/[\\/]+$/, '') : ''
        if (cwd === '') return ''
        const parts = cwd.split(/[\\/]/)
        return parts[parts.length - 1] ?? ''
      }
    }

    /**
     * 归一化「已关闭标签」表：只保留 `<id, 毫秒>` 且 id 非空的行，按时间留最新若干条。
     * @param {unknown} value 读到的原始 JSON。
     * @returns {Record<string, number>} 归一化后的表。
     */
    function normalizeClosed(value) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
      const entries = []
      for (const [id, at] of Object.entries(value)) {
        if (typeof id !== 'string' || id === '') continue
        if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) continue
        entries.push([id, Math.floor(at)])
      }
      entries.sort((left, right) => left[1] - right[1])
      const kept = entries.slice(Math.max(0, entries.length - CLOSED_LIMIT))
      return Object.fromEntries(kept)
    }

    /**
     * 排序比较函数。
     *
     * 顺序（默认 `attentionFirst === false`）：
     *   1. 进行中：按 `startedAt` **降序**——越晚开始的那一轮越靠前（最近开始的在最左）；
     *   2. 等待选择：按最近活动倒序（刚弹出提示的更靠前）；
     *   3. 已完成：按最近活动倒序。
     *
     * `attentionFirst === true` 时把 1、2 两组对调。同组内用 id 兜底，保证顺序稳定
     * （不会因为对象键顺序抖动而让 React key 乱跳）。
     * @param {object} left 左行。
     * @param {object} right 右行。
     * @param {boolean} attentionFirst 是否让「等待选择」优先。
     * @returns {number} 比较结果。
     */
    function compareRows(left, right, attentionFirst) {
      const groupDelta = groupOf(left.state, attentionFirst) - groupOf(right.state, attentionFirst)
      if (groupDelta !== 0) return groupDelta
      if (left.state === STATE_RUNNING && right.state === STATE_RUNNING) {
        // 越晚开始越靠前：最近开始跑的会话排在最左边。
        if (left.startedAt !== right.startedAt) return right.startedAt - left.startedAt
      } else if (right.updatedAt !== left.updatedAt) {
        return right.updatedAt - left.updatedAt
      }
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
    }

    /**
     * 把会话列表快照 + 待交互快照 + 会话状态 + 本地记账推导成顶栏行。
     * @param {object} input 输入。
     * @param {object} input.list `sessions.list` 快照（`byId` 形状）。
     * @param {Map|object} [input.pending] `uiSession.pendingInteractions` 快照。
     * @param {Map|object} [input.statuses] `uiSession.sessionStatus` 快照（`completionUnread`）。
     * @param {(row: object) => string} [input.workspaceOf] 会话 → 工作区标题。
     * @param {Record<string, number>} [input.closedAt] 已关闭标签表。
     * @param {Map<string, number>} [input.runStartedAt] 本轮运行首次被观测到的时间。
     * @param {unknown} [input.archivedIds] 已归档会话集合。
     * @param {object} [input.config] 归一化配置。
     * @returns {{rows: object[], closedRows: object[]}} 顶栏行与被关闭的行。
     */
    function deriveRows({
      list,
      pending,
      statuses,
      workspaceOf,
      closedAt,
      runStartedAt,
      archivedIds,
      config,
      localUnread,
    } = {}) {
      const byId = list?.byId
      const empty = { rows: [], closedRows: [] }
      if (byId === null || typeof byId !== 'object') return empty
      const cfg = normalizeConfig(config)
      const closed = closedAt !== null && typeof closedAt === 'object' ? closedAt : {}
      const starts = isMapLike(runStartedAt) ? runStartedAt : new Map()
      // 状态服务缺失时（`sessionStatus` 没装）只能靠本地记账：那时**不**把完成态一律点亮——
      // 满屏绿点比没有绿点更糟。
      const statusesKnown = isMapLike(statuses)
      const workspaceTitle = typeof workspaceOf === 'function' ? workspaceOf : () => ''

      const rows = []
      const closedRows = []
      for (const [id, row] of Object.entries(byId)) {
        if (row === null || typeof row !== 'object') continue
        // 子代理会话是任务的一只手，不是用户开的对话。
        if (row.origin === 'subagent') continue
        if (isArchived(archivedIds, id)) continue

        const pendingValue = lookup(pending, id)
        const status = statusesKnown ? lookup(statuses, id) : undefined
        const running = runningOf(row, status)
        const failed = statusesKnown && status?.completionFailed === true
        const unread = statusesKnown
          ? status?.completionUnread === true || isMarked(localUnread, id)
          : isMarked(localUnread, id)
        // 优先级：等你动手（黄）> 还在跑（蓝）> 刚刚出错（红）> 跑完没看（绿）> 看过了（白）。
        // 出错排在进行中之后，是因为「还在跑」的那条还有救，不该被已有的错误盖住。
        const state = pendingValue !== undefined && pendingValue !== null
          ? STATE_ANSWER
          : running ? STATE_RUNNING : failed ? STATE_FAILED : unread ? STATE_UNREAD : STATE_READ
        // 空白「新会话」还没发过任何东西；它只有在正在跑 / 待交互时才值得占一个标签。
        if (row.blank === true && (state === STATE_UNREAD || state === STATE_READ || state === STATE_FAILED)) continue

        const updatedAt = Number.isFinite(row.updatedAt) ? row.updatedAt : 0
        const startedAt = starts.has(id) ? starts.get(id) : runStartOf(row, updatedAt)
        const item = {
          id,
          title: titleOf(row),
          workspace: workspaceTitle(row),
          state,
          pendingKind: typeof pendingValue?.kind === 'string' ? pendingValue.kind : null,
          startedAt,
          updatedAt,
        }

        // 关闭过、且这一轮在关闭之前就开始了 → 留在「已关闭」组里等恢复；
        // 关闭之后又开跑了一轮（startedAt 更新）时自动回到顶栏。
        const closedTime = closed[id]
        if (typeof closedTime === 'number' && !(startedAt > closedTime)) {
          closedRows.push(item)
          continue
        }
        rows.push(item)
      }

      rows.sort((left, right) => compareRows(left, right, cfg.attentionFirst))
      closedRows.sort((left, right) => {
        if (right.updatedAt !== left.updatedAt) return right.updatedAt - left.updatedAt
        return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
      })

      // 「已完成」只收录最近若干个：否则开过几十个对话之后，顶栏就成了第二个侧栏。
      let doneSeen = 0
      const capped = []
      for (const row of rows) {
        if (row.state !== STATE_UNREAD && row.state !== STATE_READ && row.state !== STATE_FAILED) {
          capped.push(row)
          continue
        }
        if (doneSeen >= cfg.doneLimit) continue
        doneSeen += 1
        capped.push(row)
      }
      return { rows: capped, closedRows }
    }

    /**
     * 推导 `∨` 里的「过去的会话」：最近若干天内更新过、且当前不在顶栏上的会话。
     *
     * 排除项：顶栏上已有的（`onBar`）、已关闭的、已归档的、子代理会话、空白会话。
     * 这里不看 `doneLimit`——「顶部只留 12 个已完成」与「∨ 里能翻回 2 天」是两回事。
     * @param {object} input 输入。
     * @param {object} input.list `sessions.list` 快照。
     * @param {Map<string, number>} [input.runStartedAt] 运行开始时间表。
     * @param {Record<string, number>} [input.closedAt] 已关闭标签表。
     * @param {unknown} [input.archivedIds] 已归档集合。
     * @param {(row: object) => string} [input.workspaceOf] 会话 → 工作区标题。
     * @param {Set<string>|string[]} [input.onBar] 已在顶栏（含 `>` 面板）里的会话 id。
     * @param {number} [input.days] 回看天数。
     * @param {number} [input.now] 当前时间。
     * @param {unknown} [input.statuses] 会话状态表（判「在跑」用）。
     * @returns {Array<{id: string, title: string, workspace: string, state: string, updatedAt: number, dayKey: string}>} 行。
     */
    function deriveHistory({
      list,
      runStartedAt,
      closedAt,
      archivedIds,
      workspaceOf,
      onBar,
      days,
      now = Date.now(),
      statuses,
    } = {}) {
      const byId = list?.byId
      if (byId === null || typeof byId !== 'object') return []
      const span = Math.min(MAX_HISTORY_DAYS, Math.max(MIN_HISTORY_DAYS, Math.floor(Number(days) || DEFAULT_HISTORY_DAYS)))
      const since = now - span * DAY_MS
      // 同样用鸭子类型而不是 `instanceof Set`：测试在独立 realm 里跑。
      const shown = onBar !== null && typeof onBar === 'object' && typeof onBar.has === 'function'
        ? onBar
        : new Set(Array.isArray(onBar) ? onBar : [])
      const closed = closedAt !== null && typeof closedAt === 'object' ? closedAt : {}
      const starts = isMapLike(runStartedAt) ? runStartedAt : new Map()
      const workspaceTitle = typeof workspaceOf === 'function' ? workspaceOf : () => ''

      const rows = []
      for (const [id, row] of Object.entries(byId)) {
        if (row === null || typeof row !== 'object') continue
        if (row.origin === 'subagent') continue
        if (row.blank === true) continue
        if (isArchived(archivedIds, id)) continue
        if (shown.has(id)) continue
        if (Object.hasOwn(closed, id)) continue
        const updatedAt = Number.isFinite(row.updatedAt) ? row.updatedAt : 0
        if (updatedAt < since) continue
        const startedAt = starts.has(id) ? starts.get(id) : runStartOf(row, updatedAt)
        rows.push({
          id,
          title: titleOf(row),
          workspace: workspaceTitle(row),
          state: runningOf(row, isMapLike(statuses) ? statuses.get(id) : undefined) ? STATE_RUNNING : STATE_READ,
          startedAt,
          updatedAt,
        })
      }
      rows.sort((left, right) => {
        if (right.updatedAt !== left.updatedAt) return right.updatedAt - left.updatedAt
        return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
      })
      return rows
    }

    /**
     * 把时间戳归到本地日历日（`YYYY-M-D`），用于「今天 / 昨天 / 某月某日」分组。
     * @param {number} timestamp 毫秒。
     * @returns {string} 日期键。
     */
    function dayKeyOf(timestamp) {
      const date = new Date(Number.isFinite(timestamp) ? timestamp : 0)
      return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
    }

    /**
     * 一组行的日期标题：今天 / 昨天 / M 月 D 日。
     * @param {number} timestamp 组内某一行的毫秒时间戳。
     * @param {number} now 当前时间。
     * @param {(key: string, vars?: object) => string} t 翻译函数。
     * @returns {string} 标题。
     */
    function dayLabelOf(timestamp, now, t) {
      const key = dayKeyOf(timestamp)
      if (key === dayKeyOf(now)) return t('history.today')
      if (key === dayKeyOf(now - DAY_MS)) return t('history.yesterday')
      const date = new Date(timestamp)
      return t('history.date', { m: date.getMonth() + 1, d: date.getDate() })
    }

    // ── 左侧栏揭示（点标签后把侧栏滚到目标会话） ─────────────────────────────

    /** 会话行的 `data-row-key` 前缀（官方 ui-workspace 的行约定）。 */
    const SESSION_ROW_PREFIX = 'session:'
    /** 工作区分组行的前缀。 */
    const WORKSPACE_ROW_PREFIX = 'workspace:'
    /** 揭示重试的上限：40 帧 / 1.5 秒，先到先停。 */
    const REVEAL_MAX_ATTEMPTS = 40
    const REVEAL_TIMEOUT_MS = 1500

    /**
     * 按 `data-row-key` 精确找一行。
     *
     * 不把 id 拼进 CSS 选择器：id 里可能有引号/反斜杠，拼进去会抛错或误匹配。
     * @param {Document|object|null} doc 文档。
     * @param {string} key 完整 key。
     * @returns {Element|null} 行元素。
     */
    function findRowByKey(doc, key) {
      if (doc === null || typeof doc !== 'object' || typeof doc.querySelectorAll !== 'function') return null
      if (typeof key !== 'string' || key === '') return null
      let rows
      try {
        rows = doc.querySelectorAll('[data-row-key]')
      } catch {
        return null
      }
      if (rows === null || typeof rows !== 'object' || typeof rows.length !== 'number') return null
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index]
        if (row !== null && typeof row === 'object' && row.dataset?.rowKey === key) return row
      }
      return null
    }

    /**
     * 某会话属于哪个工作区（与官方 `owningGroupKey` 同口径：第一个包含它的工作区）。
     * @param {object|undefined|null} snapshot `workspaces.list` 快照。
     * @param {string} sessionId 会话 id。
     * @returns {string|null} 工作区 id（空串 = 未分组）；无法判定时 null。
     */
    function owningWorkspaceIdOf(snapshot, sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return null
      const items = Array.isArray(snapshot?.items) ? snapshot.items : null
      if (items === null) return null
      for (const item of items) {
        if (item === null || typeof item !== 'object') continue
        if (!Array.isArray(item.sessionIds) || !item.sessionIds.includes(sessionId)) continue
        return typeof item.workspaceId === 'string' ? item.workspaceId : null
      }
      return ''
    }

    /**
     * 把一行滚到可滚动祖先的**垂直居中**位置。
     *
     * 用 `center` 而不是 `nearest`：这是「带我去看看这个会话」的显式跳转，落在中部最醒目，
     * 工作区分组标题也跟着进视野。首尾行无法真正居中时浏览器会收敛到边界，正是想要的行为。
     * @param {Element|null} row 行元素。
     * @returns {void}
     */
    function scrollRowIntoView(row) {
      if (row === null || typeof row !== 'object' || typeof row.scrollIntoView !== 'function') return
      try {
        row.scrollIntoView({ block: 'center', behavior: 'smooth' })
      } catch {
        try {
          row.scrollIntoView()
        } catch {
          /* 滚动只是锦上添花 */
        }
      }
    }

    /**
     * 把行切成「顶栏可见」与「收进 > 面板」两段。
     * @param {object[]} rows 排好序的行。
     * @param {number} limit 顶栏可见条数。
     * @returns {{visible: object[], overflow: object[]}} 两段。
     */
    function splitRows(rows, limit) {
      const list = Array.isArray(rows) ? rows : []
      const raw = Number(limit)
      const count = Number.isFinite(raw)
        ? Math.min(MAX_VISIBLE_TABS, Math.max(MIN_VISIBLE_TABS, Math.floor(raw)))
        : DEFAULT_VISIBLE_TABS
      return { visible: list.slice(0, count), overflow: list.slice(count) }
    }

    /**
     * 这一轮运行对应的最近一次「人类输入」时间。
     *
     * 新版宿主把 `updatedAt` 写成最近活动的最大值（运行中的回复/工具输出也会推高它），
     * 不能再拿它当开始时间。列表行里随投影带出的
     * `projectionValues.sessionListMetadata.lastPromptAt` 才是用户发出这一轮输入的时刻；
     * 旧宿主或投影尚未到达时返回 null，由调用方回落到 `updatedAt`。
     * @param {object} row 会话行。
     * @returns {number|null} 最近一次人类输入时间；读不到时为 null。
     */
    function lastPromptAtOf(row) {
      const candidates = [
        row?.projectionValues?.sessionListMetadata?.lastPromptAt,
        row?.sessionListMetadata?.lastPromptAt,
        row?.lastPromptAt,
      ]
      for (const value of candidates) {
        if (typeof value === 'number' && Number.isFinite(value)) return value
      }
      return null
    }

    /**
     * 本轮运行开始时间的兜底读取：优先人类输入时间，其次 `updatedAt`，最后 `now`。
     * @param {object} row 会话行。
     * @param {number} fallback 兜底时间戳。
     * @returns {number} 开始时间。
     */
    function runStartOf(row, fallback) {
      const promptAt = lastPromptAtOf(row)
      if (promptAt !== null) return promptAt
      return Number.isFinite(row?.updatedAt) ? row.updatedAt : fallback
    }

    /**
     * 维护「本轮运行开始时间」表：首次观测到某会话在跑时优先记下它的 lastPromptAt；
     * 宿主把用户输入投影进列表，因此这正好是 17 分 / 18 分那两轮的开始时刻。
     * `updatedAt` 会随运行中的活动增长，只在没有 lastPromptAt 的旧宿主里作为兜底。
     * 同一会话在跑期间 lastPromptAt 变了（又发了一轮），同步更新表；停止运行后删掉。
     * @param {Map<string, number>} map 表（原地修改）。
     * @param {object} list `sessions.list` 快照。
     * @param {number} now 兜底时间戳。
     * @param {unknown} [statuses] 会话状态表（判「在跑」用）。
     * @returns {boolean} 表是否发生变化。
     */
    function trackRunStarts(map, list, now, statuses) {
      const byId = list?.byId
      if (byId === null || typeof byId !== 'object') return false
      let changed = false
      const seen = new Set()
      for (const [id, row] of Object.entries(byId)) {
        if (!runningOf(row, isMapLike(statuses) ? statuses.get(id) : undefined)) continue
        seen.add(id)
        const promptAt = lastPromptAtOf(row)
        if (!map.has(id)) {
          map.set(id, runStartOf(row, now))
          changed = true
        } else if (promptAt !== null && map.get(id) !== promptAt) {
          // 投影后到，或同一会话在运行中又收到一轮人类输入：换成真实开始时间。
          map.set(id, promptAt)
          changed = true
        }
      }
      for (const id of [...map.keys()]) {
        if (seen.has(id)) continue
        map.delete(id)
        changed = true
      }
      return changed
    }

    /**
     * 维护「刚完成、没看过」的本地记账（运行边沿）。
     *
     * 规则：
     *   - `running: true → false` 且**不是**当前主视图 → 记一笔未读；
     *   - 变成当前主视图（或已经在看它的那一轮）→ 立刻清掉这笔；
     *   - 页面刚加载时所有人都是「首次观测」，不产生任何边沿，所以老会话不会被点绿。
     * @param {Map<string, boolean>} lastRunning 上一轮的在跑状态（原地更新）。
     * @param {Map<string, number>} ledger 未读记账（原地更新）。
     * @param {object} list `sessions.list` 快照。
     * @param {string|undefined} currentId 当前主视图会话。
     * @param {number} now 时间戳。
     * @param {unknown} [statuses] 会话状态表（判「在跑」用）。
     * @returns {boolean} 记账是否变化（供调试，不影响渲染）。
     */
    function updateUnreadEdges(lastRunning, ledger, list, currentId, now, statuses) {
      const byId = list?.byId
      if (byId === null || typeof byId !== 'object') return false
      let changed = false
      for (const [id, row] of Object.entries(byId)) {
        const wasRunning = lastRunning.get(id) === true
        const isRunning = runningOf(row, isMapLike(statuses) ? statuses.get(id) : undefined)
        if (wasRunning && !isRunning) {
          if (id === currentId) {
            if (ledger.delete(id)) changed = true
          } else if (!ledger.has(id)) {
            ledger.set(id, now)
            changed = true
          }
        }
        lastRunning.set(id, isRunning)
        if (id === currentId && !isRunning && ledger.delete(id)) changed = true
      }
      return changed
    }

    // ── 小工具 ────────────────────────────────────────────────────────────────

    /**
     * 新建一个可订阅快照仓库（`useSyncExternalStore` 的形状）。
     * @param {unknown} initial 初始快照。
     * @returns {{getSnapshot: () => unknown, subscribe: (fn: () => void) => () => void, set: (next: unknown) => void}} 仓库。
     */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          if (next === value) return
          value = next
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch (error) {
              console.warn(`[${NS}] 订阅者回调失败`, error)
            }
          }
        },
      }
    }

    /**
     * 读一份 localStorage JSON。
     * @param {string} key 键。
     * @param {unknown} fallback 缺失 / 坏值时的回落。
     * @returns {unknown} 读到的值。
     */
    function readJson(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key)
        if (raw === null || raw === '') return fallback
        return JSON.parse(raw)
      } catch {
        return fallback
      }
    }

    /**
     * 写一份 localStorage JSON（失败只记日志：隐私模式 / 配额满时不该炸掉界面）。
     * @param {string} key 键。
     * @param {unknown} value 值。
     * @returns {void}
     */
    function writeJson(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch (error) {
        console.warn(`[${NS}] 写入 localStorage 失败：${key}`, error)
      }
    }

    /** `useSyncExternalStore`，老 React 上退化成 useState + effect。 */
    const useSyncExternalStore = typeof React.useSyncExternalStore === 'function'
      ? React.useSyncExternalStore
      : (subscribe, getSnapshot) => {
        const [value, setValue] = React.useState(getSnapshot)
        React.useEffect(() => subscribe(() => { setValue(getSnapshot()) }), [subscribe, getSnapshot])
        return value
      }

    /** 当前语言 id：优先 locale 服务，其次 navigator.language。 */
    function currentLanguage(ctx) {
      try {
        const locale = ctx.get?.('locale')
        const active = locale?.getSnapshot?.()?.active ?? locale?.getLocale?.()?.active
        if (typeof active === 'string' && active !== '') return active
      } catch {
        /* 忽略：回落到 navigator */
      }
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') return navigator.language
      } catch {
        /* 忽略 */
      }
      return 'zh'
    }

    // ── 图标 ──────────────────────────────────────────────────────────────────

    /**
     * 官方「深度求索中」那只鲸鱼尾巴的静态路径。
     *
     * 原样取自 `@deepseek-ai/dsh-client-ui-chat` 的 `RunningWhaleTail`（16×16 视框、1px 描边、
     * `currentColor`）。那边靠一张 APNG 遮罩做动画，这里不需要那份图片：同一条路径 + CSS 摆尾，
     * 在 15px 上看着就是同一只尾巴在摆，而且跟着主题色走。
     */
    const WHALE_TAIL_PATH = 'M8.844 13.742C8.967 12.328 8.45 10.4 8.45 9.65C8.45 8.94 8.88 8.43 9.6 8.43C11.285 8.43 12.106 8.281 12.685 8.104C13.71 7.791 14.585 6.768 15.055 5.945C15.137 5.803 14.99 5.641 14.829 5.671C13.829 5.86 12.828 5.376 11.827 4.978C10.659 4.514 9.491 4.707 8.935 4.876C8.805 4.915 8.658 4.819 8.636 4.686C8.468 3.643 7.405 2.615 5.498 2.238C4.54 2.048 3.748 1.574 3.347 1.202C3.252 1.113 3.088 1.125 3.03 1.242C2.628 2.059 2.168 3.82 5.248 6.115C5.82 6.494 6.31 6.785 6.574 7.637C6.72 8.104 6.157 9.168 6.061 9.368C5.157 11.27 5.089 12.19 4.926 13.742'

    /**
     * 进行中的图标：**官方那只鲸鱼尾巴，蓝色，左右摆**。
     *
     * 语义上它就是「深度求索中」——官方在回复流里用同一只尾巴表示模型正在跑；搬到顶栏上，
     * 一眼就能看出「这个会话在出结果」。摆尾绕尾巴根部来转（左下那截几乎是定点），
     * 所以看着像在游，不像被放在转盘上。所有进行中的标签共享同一个负 `animation-delay`。
     * @param {{size?: number}} props 尺寸。
     * @returns {object} 元素。
     */
    function RunningIcon({ size = 15 }) {
      return h('span', {
        className: 'dsh-stabs__tailWag',
        style: { '--dsh-stabs-phase': `${spinnerPhaseMs()}ms` },
        'aria-hidden': 'true',
      }, h('svg', {
        className: 'dsh-stabs__tail',
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
      }, h('path', {
        d: WHALE_TAIL_PATH,
        // 路径是**开口**的（没有 Z）：必须显式 fill:none，否则宿主那边的 `svg{fill}` 规则会把它填成一坨。
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })))
    }

    /**
     * 状态圆点：绿 = 已完成未读，黄 = 等待选择。
     *
     * 不是一颗死板的实心圆：外圈一层同色低透明度光环 + 芯部一道内侧高光，深浅色下都有体积感，
     * 但只用 `currentColor` 派生，仍然跟着主题走。
     * @param {{state: string}} props 状态。
     * @returns {object} 元素。
     */
    function StateDot({ state }) {
      return h('span', { className: 'dsh-stabs__dot', 'data-state': state, 'aria-hidden': 'true' },
        h('span', { className: 'dsh-stabs__dotCore' }))
    }

    /**
     * DS 鲨鱼（等待选择与完成态图标）：同一个原生 `FishLogo`，用颜色区分状态。
     *
     *   - 等待选择 → 状态黄（`--dsw-alias-state-warn-primary`）
     *   - 未读 → 状态绿（`--dsw-alias-state-success-primary`）
     *   - 已读 → 主题默认前景色（深色主题下就是白色；浅色主题下是墨色，否则白鱼在白底上看不见）
     *   - 出错 → 状态红（`--dsw-alias-state-error-primary`）
     *
     * 拿不到原生图形时回落到状态圆点，绝不出现「没有图标」的空白。
     * @param {{tone?: 'answer'|'unread'|'read'|'failed'}} props 色调。
     * @returns {object} 元素。
     */
    function FishIcon({ tone = 'read' }) {
      if (NativeFishLogo === null) {
        return h(StateDot, { state: tone === 'answer' ? STATE_ANSWER : tone === 'read' ? STATE_READ : tone === 'failed' ? STATE_FAILED : STATE_UNREAD })
      }
      return h('span', {
        className: `dsh-stabs__fish dsh-stabs__fish--${tone}`,
        'aria-hidden': 'true',
      }, h(NativeFishLogo, { size: 15 }))
    }

    /** 线性图标统一规格：10×10 视框、圆头圆角、1.5 描边。 */
    function glyphProps(extra) {
      return {
        className: 'dsh-stabs__glyph',
        viewBox: '0 0 12 12',
        width: 12,
        height: 12,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
        ...extra,
      }
    }

    /** 向右的箭头（`>` 按钮；展开后由 CSS 转 180°）。 */
    function ChevronRightIcon() {
      return h('svg', glyphProps(), h('path', { d: 'M4.5 2.75 L8 6 L4.5 9.25' }))
    }

    /** 向下的箭头（`∨` 按钮）。 */
    function ChevronDownIcon() {
      return h('svg', glyphProps(), h('path', { d: 'M2.75 4.75 L6 8 L9.25 4.75' }))
    }

    /** 关闭标记（标签上的 ×）。 */
    function CloseIcon() {
      return h('svg', glyphProps({ 'stroke-width': 1.4 }), h('path', { d: 'M3.25 3.25 L8.75 8.75 M8.75 3.25 L3.25 8.75' }))
    }

    /**
     * 按状态选图标：进行中转圈、等待选择黄鲨鱼、已完成未读绿鲨鱼、已完成已读默认色鲨鱼，出错红鲨鱼。
     * @param {{state: string, size?: number}} props 状态与尺寸。
     * @returns {object} 元素。
     */
    function StateIcon({ state, size }) {
      if (state === STATE_RUNNING) return h(RunningIcon, { size: size ?? 15 })
      if (state === STATE_ANSWER) return h(FishIcon, { tone: 'answer' })
      if (state === STATE_FAILED) return h(FishIcon, { tone: 'failed' })
      if (state === STATE_UNREAD) return h(FishIcon, { tone: 'unread' })
      if (state === STATE_READ) return h(FishIcon, { tone: 'read' })
      return h(StateDot, { state })
    }

    /**
     * 一行会话的悬停提示：标题 / 工作区（+ 状态）。
     *
     * 需求要的就是「鼠标悬浮标题时显示项目工作区名称」，所以工作区单独一行放在第二行，
     * 不与标题挤在一起；状态也顺带给出来。
     * @param {object} row 行。
     * @param {(key: string, vars?: object) => string} t 翻译函数。
     * @returns {string} 提示文本。
     */
    function tooltipOf(row, t) {
      const lines = [row.title]
      const second = [row.workspace, t(`state.${row.state}`)].filter((part) => typeof part === 'string' && part !== '')
      if (second.length > 0) lines.push(second.join(' · '))
      return lines.join('\n')
    }

    // ── 样式 ──────────────────────────────────────────────────────────────────

    /** 组件的样式表；作为 React 元素渲染，卸载时随之消失。 */
    const STYLE_TEXT = `
.dsh-stabs{--dsh-stabs-caption:138px;box-sizing:border-box;color:var(--dsw-alias-label-primary);font:inherit;line-height:1;-webkit-app-region:no-drag}
/* 包裹层：只用来判断「点在标签条/面板里还是外面」，不参与布局。 */
.dsh-stabs__root{display:contents}
.dsh-stabs *{box-sizing:border-box}
.dsh-stabs__row{display:flex;align-items:center;gap:4px;min-width:0;width:100%}
/* 标签区**按内容宽度**排，不抢占剩余空间：这样 > 与 ∨ 紧跟在最后一个标签后面，
   而不是被推到标题栏最右端。放不下时整块一起收缩（标签自己省略号），> 不会被挤出去。 */
.dsh-stabs__tabs{display:flex;align-items:center;gap:4px;flex:0 1 auto;min-width:0;overflow:hidden}
/* 开头的标题：颜色在设置里选（默认状态绿）。字号默认跟随 DSH 设置里的「字号大小」(--dsh-content-font-size)；
   插件里选了固定字号时由 --dsh-stabs-caption-font-size 覆盖。后面跟一条同色竖线。 */
.dsh-stabs__caption{flex:none;display:inline-flex;align-items:center;gap:5px;height:calc(1em + 8px);padding-right:7px;color:var(--dsh-stabs-caption-color,#22c55e);font-size:var(--dsh-stabs-caption-font-size,var(--dsh-content-font-size,14px));letter-spacing:.06em;white-space:nowrap;user-select:none}
.dsh-stabs__captionText{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-stabs__caption::after{content:'';width:1px;height:1.2em;background:color-mix(in srgb,var(--dsh-stabs-caption-color,#22c55e) 60%,transparent);opacity:.9}
/* 与左侧栏对齐：标题框从菜单锚点撑到侧栏右边界，文字靠右；负 margin 抵掉 row 的 gap，
   让首个标签的左缘正好落在侧栏那条竖线上（标题末尾的竖线也落在同一条线上）。 */
.dsh-stabs[data-align="sidebar"] .dsh-stabs__caption{width:var(--dsh-stabs-caption-w);justify-content:flex-end;padding-right:0;margin-right:-4px;overflow:hidden}
.dsh-stabs__caption--empty::after{display:none}
.dsh-stabs--chrome{position:fixed;top:0;height:var(--dsh-windows-titlebar-height,40px);left:calc(var(--dsh-windows-menu-start,48px) + 108px);right:calc(var(--dsh-stabs-caption,138px) + 8px);z-index:1090;display:flex;align-items:center;pointer-events:auto}
.dsh-stabs--header{display:inline-flex;align-items:center;min-width:0;max-width:100%}
html:not([data-windows-titlebar]) .dsh-stabs--chrome{display:none}
html[data-windows-titlebar] .dsh-stabs--header{display:none}
/* 会话标签文字：默认与左侧栏会话行同字体（14px / 20px / 400，字体族跟随应用）；插件里选了固定字号时
   由 --dsh-stabs-tab-font-size 覆盖，所有标签、> / ∨ / × 按钮与 ∨ 面板一起缩放。 */
.dsh-stabs__tab{--dsh-stabs-tab-max:220px;flex:0 1 auto;min-width:44px;max-width:var(--dsh-stabs-tab-max);display:inline-flex;align-items:center;gap:6px;height:calc(1em + 10px);padding:0 4px 0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;overflow:hidden;transition:background .12s ease,border-color .12s ease,box-shadow .12s ease}
.dsh-stabs--chrome .dsh-stabs__tab{height:calc(1em + 10px);--dsh-stabs-tab-max:190px}
/* 「慢慢被拉出来」：新出现的标签从 0 宽长到自己的宽度，逐条错开（延迟由行内 style 给出）。 */
.dsh-stabs__tab[data-fresh="1"]{animation:dsh-stabs-tab-in .26s cubic-bezier(.22,.8,.3,1) both}
@keyframes dsh-stabs-tab-in{from{max-width:0;opacity:0;transform:translateX(-6px)}to{max-width:var(--dsh-stabs-tab-max,220px);opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.dsh-stabs__tab[data-fresh="1"]{animation:none}}
.dsh-stabs__tab:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
/* 选中的会话条：外框与光圈用设置里的颜色（默认鲸尾蓝），优先于「等待选择」的状态边框。 */
.dsh-stabs__tab[data-active="true"]{border-color:var(--dsh-stabs-active-color,#4176e6);background:var(--dsw-alias-bg-layer-2);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsh-stabs-active-color,#4176e6) 35%,transparent)}
.dsh-stabs__tab[data-state="answer"]:not([data-active="true"]){border-color:var(--dsw-alias-state-warn-primary)}
/* 标题默认省略号截断；只有选中的标签、且文字确实显示不全时才走马灯（data-marquee=1）。
   走马灯是持续向左滚：内层文字保持全文宽度，并在它右边绝对定位一份同样的文字；
   第一份滚出左边时，第二份正好接上，循环没有空白，也不左右回摆。
   减弱动效偏好由 JS 判断，那种情况下不启用 data-marquee，仍是普通省略号。 */
.dsh-stabs__label{min-width:0;overflow:hidden;white-space:nowrap;font-weight:400;line-height:1.428571}
.dsh-stabs__labelText{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:inherit}
.dsh-stabs__label[data-marquee="1"] .dsh-stabs__labelText{display:inline-block;position:relative;width:max-content;max-width:none;overflow:visible;text-overflow:clip;animation:dsh-stabs-marquee var(--dsh-stabs-marquee-duration,8000ms) linear infinite;will-change:transform}
.dsh-stabs__labelGhost{position:absolute;top:0;left:calc(100% + 40px);white-space:nowrap;pointer-events:none}
@keyframes dsh-stabs-marquee{from{transform:translateX(0)}to{transform:translateX(calc(-100% - 40px))}}
.dsh-stabs__close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:1.15em;height:1.15em;min-width:16px;min-height:16px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;opacity:.55;transition:opacity .12s ease,background .12s ease,color .12s ease}
.dsh-stabs__tab:hover .dsh-stabs__close{opacity:.9}
.dsh-stabs__close:hover{opacity:1;background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-primary)}
.dsh-stabs__more{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:3px;height:calc(1em + 10px);min-width:22px;padding:0 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;transition:background .12s ease,color .12s ease,border-color .12s ease}
.dsh-stabs__more:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
/* 展开后箭头翻个身，表示「再点一次收回去」。 */
.dsh-stabs__more .dsh-stabs__glyph{transition:transform .2s ease}
.dsh-stabs__more[aria-expanded="true"]{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}
.dsh-stabs__more[aria-expanded="true"] .dsh-stabs__glyph{transform:rotate(180deg)}
.dsh-stabs__moreCount{font-size:.85em;opacity:.75}
/* ∨：过去的会话。比 > 更安静，常驻。 */
.dsh-stabs__history{flex:none;display:inline-flex;align-items:center;justify-content:center;width:calc(1em + 6px);height:calc(1em + 10px);min-width:20px;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1;cursor:pointer;transition:background .12s ease,color .12s ease,border-color .12s ease}
.dsh-stabs__history:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsh-stabs__history[aria-expanded="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1)}
.dsh-stabs__history .dsh-stabs__glyph{transition:transform .2s ease}
.dsh-stabs__history[aria-expanded="true"] .dsh-stabs__glyph{transform:rotate(180deg)}
.dsh-stabs__glyph{display:block;flex:none;width:1em;height:1em}
.dsh-stabs__close .dsh-stabs__glyph{width:.85em;height:.85em}
/* DS 鲨鱼：状态黄＝等待选择，状态绿＝未读，状态红＝出错，默认色（深色主题即白色）＝已读；同一份原生图形，只换颜色。 */
.dsh-stabs__fish{flex:none;display:inline-flex;align-items:center;color:var(--dsw-alias-label-primary);opacity:.82}
.dsh-stabs__fish--answer{color:var(--dsw-alias-state-warn-primary);opacity:1}
.dsh-stabs__fish--unread{color:var(--dsw-alias-state-success-primary);opacity:1}
.dsh-stabs__fish--failed{color:var(--dsw-alias-state-error-primary);opacity:1}
.dsh-stabs__fish svg{display:block;width:1.1em;height:1.1em}
/* 进行中的蓝鲸鱼：绕靠近尾部的一点左右摆，像在游，而不是在翻跟头。 */
/* 进行中的蓝鲸尾：绕尾巴根部左右摆（左下那截几乎定点），像在游。 */
/* 颜色用 --dsw-alias-state-business-primary（= deepseek-500 那种蓝）：
   --dsw-alias-brand-primary 在官方主题里是中性墨色/近白，拿来当「蓝」会得到一条白尾巴。 */
.dsh-stabs__tailWag{flex:none;display:grid;place-items:center;width:1.1em;height:1.1em;color:var(--dsw-alias-state-business-primary,#4176e6);transform-origin:38% 66%;animation:dsh-stabs-tail-wag .78s ease-in-out infinite alternate;animation-delay:var(--dsh-stabs-phase,0ms);will-change:transform}
.dsh-stabs__tail{display:block;width:100%;height:100%}
@keyframes dsh-stabs-tail-wag{from{transform:rotate(-13deg)}to{transform:rotate(13deg)}}
@media (prefers-reduced-motion: reduce){.dsh-stabs__tailWag{animation:none}}
.dsh-stabs__dot{position:relative;display:inline-block;flex:none;width:.75em;height:.75em;color:var(--dsw-alias-state-success-primary)}
/* 光环 + 芯部：一层同色低透明度的柔光，一道内侧高光，深浅色下都有体积感。 */
.dsh-stabs__dot::before{content:'';position:absolute;inset:-1px;border-radius:50%;background:currentColor;opacity:.16}
.dsh-stabs__dotCore{position:absolute;inset:20%;border-radius:50%;background:currentColor;box-shadow:inset 0 .5px .5px rgba(255,255,255,.45),inset 0 -.5px .5px rgba(0,0,0,.12)}
.dsh-stabs__dot[data-state="answer"]{color:var(--dsw-alias-state-warn-primary)}
@media (prefers-reduced-motion: reduce){.dsh-stabs__spinner-rotor,.dsh-stabs__spinner-arc{animation:none}}
.dsh-stabs__menu{position:fixed;z-index:1200;min-width:210px;max-width:min(330px,calc(100vw - 24px));max-height:min(60vh,420px);overflow:auto;padding:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 12px 32px rgba(0,0,0,.28);font:inherit;font-size:var(--dsh-stabs-tab-font-size,14px);line-height:1.3;-webkit-app-region:no-drag;animation:dsh-stabs-menu-in .18s ease-out both}
/* 从按钮那一侧「长出来」：左对齐（往右展开）时原点在左上，右对齐时在右上。 */
.dsh-stabs__menu[data-anchor="left"]{transform-origin:top left;animation-name:dsh-stabs-menu-in-left}
.dsh-stabs__menu[data-anchor="right"]{transform-origin:top right;animation-name:dsh-stabs-menu-in-right}
@keyframes dsh-stabs-menu-in-left{from{opacity:0;transform:translate(-6px,-3px) scale(.985)}to{opacity:1;transform:none}}
@keyframes dsh-stabs-menu-in-right{from{opacity:0;transform:translate(6px,-3px) scale(.985)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.dsh-stabs__menu{animation:none}}
.dsh-stabs__menuGroup{padding:6px 6px 2px;color:var(--dsw-alias-label-secondary);font-size:.78em;letter-spacing:.04em}
.dsh-stabs__menuRow{display:flex;align-items:center;gap:6px;width:100%;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:1em;line-height:1.3;text-align:left;cursor:pointer}
.dsh-stabs__menuRow:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-stabs__menuLabel{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-stabs__menuIconSlot{flex:none;width:12px;height:12px}
.dsh-stabs__menuWorkspace{flex:none;margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:.78em;white-space:nowrap;max-width:40%;overflow:hidden;text-overflow:ellipsis}
.dsh-stabs__menuRestore{flex:none;margin-left:auto;padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:.78em;cursor:pointer}
.dsh-stabs__menuRestore:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}
.dsh-stabs__menuSep{height:1px;margin:4px 2px;background:var(--dsw-alias-border-l1)}
.dsh-stabs__menuEmpty{padding:6px;color:var(--dsw-alias-label-secondary);font-size:.85em}
.dsh-stabs-cfg{display:flex;flex-direction:column;gap:10px;margin:8px 0 4px;font:inherit}
.dsh-stabs-cfg__title{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600;letter-spacing:.02em}
.dsh-stabs-cfg__about{display:flex;flex-direction:column;gap:5px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.dsh-stabs-cfg__aboutHead{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.dsh-stabs-cfg__aboutTitle{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dsh-stabs-cfg__aboutHint{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);text-decoration:none}
.dsh-stabs-cfg__aboutHint:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}
.dsh-stabs-cfg__badges{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:1px 0 2px}
.dsh-stabs-cfg__badge{position:relative;display:inline-flex;align-items:stretch;height:20px;border-radius:3px;overflow:hidden;text-decoration:none !important;font:500 11px/20px Verdana,Geneva,'DejaVu Sans',sans-serif;letter-spacing:.01em;white-space:nowrap;box-shadow:0 0 0 1px rgba(0,0,0,.12);transition:filter .12s ease}
.dsh-stabs-cfg__badge::after{content:'';position:absolute;inset:0;background:linear-gradient(to bottom,rgba(255,255,255,.12),rgba(0,0,0,.12));pointer-events:none}
.dsh-stabs-cfg__badge:hover{filter:brightness(1.08);text-decoration:none}
.dsh-stabs-cfg__badgeSide{display:inline-flex;align-items:center;gap:4px;padding:0 6px 0 5px}
.dsh-stabs-cfg__badgeSide--value{padding:0 6px;font-weight:700}
.dsh-stabs-cfg__badgeIcon{display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;flex:none}
.dsh-stabs-cfg__badgeIcon svg{display:block;width:12px;height:12px}
.dsh-stabs-cfg__badge--npm .dsh-stabs-cfg__badgeSide:first-child{background:#555;color:#fff}
.dsh-stabs-cfg__badge--npm .dsh-stabs-cfg__badgeSide--value{background:#4b0;color:#fff}
.dsh-stabs-cfg__badge--stars{background:#fcfcfc;color:#333;box-shadow:0 0 0 1px #d5d5d5}
.dsh-stabs-cfg__badge--stars .dsh-stabs-cfg__badgeSide:first-child{background:#fcfcfc}
.dsh-stabs-cfg__badge--stars .dsh-stabs-cfg__badgeSide--value{background:#fafafa;color:#333;box-shadow:inset 1px 0 0 rgba(0,0,0,.06)}
.dsh-stabs-cfg__badge--dshfind .dsh-stabs-cfg__badgeSide:first-child{background:#3f3f46;color:#fff}
.dsh-stabs-cfg__badge--dshfind .dsh-stabs-cfg__badgeSide--value{background:#4f6ef7;color:#fff}
.dsh-stabs-cfg__links{display:flex;flex-direction:column}
.dsh-stabs-cfg__link{display:flex;align-items:baseline;gap:7px;padding:4px 0;color:inherit;text-decoration:none}
.dsh-stabs-cfg__link + .dsh-stabs-cfg__link{border-top:1px solid color-mix(in srgb,var(--dsw-alias-border-l1) 65%,transparent)}
.dsh-stabs-cfg__linkLabel{flex:0 0 auto;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}
.dsh-stabs-cfg__linkValue{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-primary);font-size:11px;line-height:1.5;overflow-wrap:anywhere}
.dsh-stabs-cfg__link:hover .dsh-stabs-cfg__linkValue{text-decoration:underline;color:var(--dsw-alias-brand-primary)}
.dsh-stabs-cfg__linkArrow{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}
.dsh-stabs-cfg__row{display:flex;flex-direction:column;gap:3px}
.dsh-stabs-cfg__inline{display:flex;align-items:center;gap:8px}
.dsh-stabs-cfg__label{font-size:13px;line-height:1.4;color:var(--dsw-alias-label-primary)}
.dsh-stabs-cfg__hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsh-stabs-cfg__select{align-self:flex-start;min-width:88px;margin-top:2px;padding:3px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}
.dsh-stabs-cfg__check{flex:none;width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.dsh-stabs-cfg__colorRow{display:flex;align-items:center;gap:8px;align-self:flex-start;margin-top:2px}
.dsh-stabs-cfg__color{width:38px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-layer-1);cursor:pointer}
.dsh-stabs-cfg__color::-webkit-color-swatch-wrapper{padding:2px}
.dsh-stabs-cfg__color::-webkit-color-swatch{border:0;border-radius:4px}
.dsh-stabs-cfg__hex{font-family:ui-monospace,Consolas,'SF Mono',monospace;font-size:12px;color:var(--dsw-alias-label-secondary);min-width:62px}
.dsh-stabs-cfg__reset{padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1.4;cursor:pointer}
.dsh-stabs-cfg__reset:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}
.dsh-stabs-cfg__reset:disabled{opacity:.45;cursor:default}
`

    // ── 顶部标签条 ────────────────────────────────────────────────────────────

    /**
     * 生成顶部标签条组件。
     * @param {object} deps 依赖：`store`（行快照）、`config`（配置仓库）、动作与文案。
     * @param {'chrome'|'header'} variant 渲染位置。
     * @returns {Function} 组件。
     */
    function createTabsBar(deps, variant) {
      const { store, configStore, closeTab, restoreTab, openSession } = deps

      /**
       * 面板定位：贴到当前打开它的那个按钮下方，并**朝右展开**（“慢慢往右显示”）；
       * 右边放不下时退回右对齐，绝不让面板跑出窗口。
       * @param {string|null} kind 打开的是哪个面板（null = 都没开）。
       * @param {object} refs `{ overflow, history }` 两个按钮的 ref。
       * @returns {{top: number, left?: number, right?: number}|null} 位置。
       */
      function useMenuPlacement(kind, refs) {
        const [box, setBox] = React.useState(null)
        React.useEffect(() => {
          if (kind === null) return () => {}
          const measure = () => {
            const node = kind === 'overflow' ? refs.overflow.current : refs.history.current
            const rect = node?.getBoundingClientRect?.()
            // 隐藏的变体（桌面壳里那条 Web 顶栏）量出来是空矩形；这时回落到
            // 「贴在标题栏下沿、窗口控件左侧」，绝不能把面板放到 (0,0) 去。
            const measured = rect !== undefined && rect !== null && rect.width > 0 && rect.height > 0
            if (!measured) {
              setBox({ top: 44, right: 146 })
              return
            }
            const viewport = window.innerWidth || 1280
            const top = Math.round(rect.bottom + 6)
            // 一律左对齐 = 从按钮向左边缘**往右展开**；再夹进窗口，绝不让面板跑出去。
            const width = Math.min(330, Math.max(210, viewport - 24))
            const left = Math.min(Math.max(8, Math.round(rect.left)), Math.max(8, viewport - width - 8))
            setBox({ top, left })
          }
          measure()
          const onResize = () => { measure() }
          window.addEventListener('resize', onResize)
          return () => { window.removeEventListener('resize', onResize) }
        }, [kind, refs])
        return box
      }

      /** 点外面 / 按 Esc 关闭面板。 */
      function useDismiss(open, close) {
        const ref = React.useRef(null)
        React.useEffect(() => {
          if (!open) return () => {}
          const onPointerDown = (event) => {
            const root = ref.current
            if (root !== null && event.target instanceof Node && root.contains(event.target)) return
            close()
          }
          const onKeyDown = (event) => {
            if (event.key === 'Escape') close()
          }
          document.addEventListener('pointerdown', onPointerDown, true)
          document.addEventListener('keydown', onKeyDown, true)
          return () => {
            document.removeEventListener('pointerdown', onPointerDown, true)
            document.removeEventListener('keydown', onKeyDown, true)
          }
        }, [open, close])
        return ref
      }

      /**
       * 标题栏锚点：桌面壳的顶栏左侧是「应用 / 编辑 …」菜单，它的宽度随语言变化；
       * 直接量菜单右边缘比猜一个固定值稳。
       */
      function useTitlebarAnchor() {
        const [left, setLeft] = React.useState(null)
        React.useEffect(() => {
          if (variant !== 'chrome') return () => {}
          let raf = null
          let observer = null
          let stopAfter = 0
          const measure = () => {
            try {
              const menu = document.querySelector('[data-windows-menu]')
              const rect = menu?.getBoundingClientRect?.()
              if (rect !== undefined && rect !== null && rect.right > 0) {
                setLeft(Math.round(rect.right) + 10)
                return true
              }
            } catch {
              /* 忽略：回落到 CSS 里的默认左锚点 */
            }
            return false
          }
          const tick = () => {
            raf = null
            if (measure()) {
              try { observer?.disconnect?.() } catch { /* 忽略 */ }
              observer = null
              return
            }
            if (stopAfter <= 0) return
            stopAfter -= 1
            raf = window.requestAnimationFrame(tick)
          }
          // 顶栏菜单由 preload 注入，可能比本插件晚出现：先试 60 帧（约 1 秒）。
          stopAfter = 60
          raf = window.requestAnimationFrame(tick)
          try {
            const menu = document.querySelector('[data-windows-menu]')
            if (menu !== null && typeof ResizeObserver === 'function') {
              observer = new ResizeObserver(() => { measure() })
              observer.observe(menu)
            }
          } catch {
            /* 忽略 */
          }
          return () => {
            if (raf !== null) window.cancelAnimationFrame(raf)
            try { observer?.disconnect?.() } catch { /* 忽略 */ }
          }
        }, [])
        return left
      }

      /**
       * 标题与标签对齐左侧栏时，至少给标题留多宽。再窄就退回旧布局。
       * 30px 大约还能放下两个字 + 竖线；更窄时标题文字会先省略（`text-overflow`），竖线仍贴边界。
       */
      const MIN_ALIGNED_CAPTION = 30

      /**
       * 左侧栏的右边界（视口 x 坐标，px）。
       *
       * 布局帧（AppFrame）是一个三列 grid：侧栏 / 主区 / 右栏。侧栏列宽由拖动条决定
       * （264–420，默认 280）、收起时是 56 的轨道、抽屉模式是 0——没有公开服务暴露它，
       * 所以直接量帧的几何：`grid-template-columns` 的计算值第一条就是侧栏列宽，
       * 加上帧自身的左边界就是那条竖线。
       *
       * 拖宽、折叠、抽屉开关都会改帧的 style / 属性，用 MutationObserver 盯着帧（一帧内合并重算），
       * 再补一个 window resize。没有帧（别的宿主）或侧栏不在（列宽 0）时返回 null，
       * 调用方退回原来的「菜单 → 标题 → 标签」布局。
       * @returns {number|null} 侧栏右边界 x；量不到时为 null。
       */
      function useSidebarEdge() {
        const [edge, setEdge] = React.useState(null)
        React.useEffect(() => {
          if (variant !== 'chrome') return () => {}
          let timer = null
          let observer = null
          let stopAfter = 0
          let frame = null
          const read = () => {
            try {
              if (frame === null || frame.isConnected !== true) {
                frame = document.querySelector('[data-shell-overlay]')?.parentElement ?? null
                if (frame !== null && observer !== null) observer.observe(frame, { attributes: true })
              }
              if (frame === null) return null
              const rect = frame.getBoundingClientRect()
              const tracks = String(getComputedStyle(frame).gridTemplateColumns || '').trim().split(/\s+/)
              const first = parseFloat(tracks[0] ?? '')
              if (!Number.isFinite(first)) return null
              const value = Math.round(rect.left + first)
              return value > 0 ? value : null
            } catch {
              return null
            }
          }
          const commit = () => {
            timer = null
            const value = read()
            setEdge((old) => (old === value ? old : value))
          }
          const schedule = () => {
            if (timer !== null) return
            timer = window.setTimeout(commit, 16)
          }
          // 用定时器而不是 rAF：窗口在后台 / 被遮挡时 rAF 会被节流甚至不触发，
          // 但侧栏拖宽、折叠的跟随不该受可见性影响；16ms 的合并粒度对这里足够。
          // 布局帧可能比本插件晚挂载：找到之前每 16ms 试一次，最多 60 次。
          const tick = () => {
            commit()
            if (frame !== null || stopAfter <= 0) return
            stopAfter -= 1
            timer = window.setTimeout(tick, 16)
          }
          try {
            if (typeof MutationObserver === 'function') {
              observer = new MutationObserver(schedule)
              frame = document.querySelector('[data-shell-overlay]')?.parentElement ?? null
              if (frame !== null) {
                observer.observe(frame, {
                  attributes: true,
                  attributeFilter: ['style', 'class', 'data-sidebar-collapsed', 'data-sidebar-drawer', 'data-dragging', 'data-animating'],
                })
              }
            }
          } catch {
            observer = null
          }
          window.addEventListener('resize', schedule)
          stopAfter = 60
          timer = window.setTimeout(tick, 16)
          return () => {
            window.removeEventListener('resize', schedule)
            if (timer !== null) window.clearTimeout(timer)
            try { observer?.disconnect?.() } catch { /* 忽略 */ }
          }
        }, [])
        return edge
      }

      function TabsBar() {
        const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
        const config = useSyncExternalStore(configStore.subscribe, configStore.getSnapshot)
        const t = deps.translate()
        const [menuOpen, setMenuOpen] = React.useState(null)
        /** `>` 按下后：把被隐藏的标签就地拉出来（不是弹菜单）。 */
        const [expanded, setExpanded] = React.useState(false)
        const anchorLeft = useTitlebarAnchor()
        const sidebarEdge = useSidebarEdge()
        const refs = React.useMemo(() => ({ overflow: React.createRef(), history: React.createRef() }), [])
        const box = useMenuPlacement(menuOpen, refs)
        const closeMenu = React.useCallback(() => { setMenuOpen(null) }, [])
        // 关闭判据挂在**外层包裹**上：标签条和面板都在里面，点面板里任意一处都不会被当成「点外面」。
        const containerRef = useDismiss(menuOpen !== null, closeMenu)

        const rows = snapshot?.rows ?? []
        const all = rows
        const limit = Math.max(1, config.visibleTabs)
        const overflowRaw = all.slice(limit)
        const visible = expanded ? all : all.slice(0, limit)
        const closedRows = snapshot?.closedRows ?? []
        const history = snapshot?.history ?? []
        const now = Number.isFinite(snapshot?.now) ? snapshot.now : Date.now()
        const totalKnown = all.length + closedRows.length + history.length

        /**
         * 新出现的标签（展开时被拉出来的那几条）打一个 `data-fresh`，由 CSS 做「从 0 宽长到内容宽」
         * 的动画并逐条错开——这就是「会话慢慢被拉出来」。
         *
         * **这两个 Hook 必须在下面的提前 return 之前**：启动时第一帧会话列表往往还是空的
         * （`totalKnown === 0` 会提前返回），等快照到了再渲染时如果这里才第一次调用 Hook，
         * React 会报「本次渲染的 Hook 比上次多」并炸掉整棵子树——正是「重启后标签条不出现」的原因。
         */
        const prevIdsRef = React.useRef(new Set())
        const freshIds = new Set()
        for (const row of visible) if (!prevIdsRef.current.has(row.id)) freshIds.add(row.id)
        React.useEffect(() => {
          prevIdsRef.current = new Set(visible.map((row) => row.id))
        })

        /**
         * 选中的会话标签如果标题显示不全，就让文字在标签内来回滚动（走马灯）；其它标签保持省略号。
         * 用内层文字块的 `scrollWidth`（全文宽）减去标签的 `clientWidth`（可见宽）得到滚动距离。
         * 这几个 Hook 同样要在下面的提前 return 之前：冷启动快照先空后有，Hook 数量不能变。
         */
        const activeId = snapshot?.currentId ?? null
        const activeLabelRef = React.useRef(null)
        const [marquee, setMarquee] = React.useState({ id: null, distance: 0, width: 0 })
        const measureMarquee = React.useCallback(() => {
          const node = activeLabelRef.current
          let distance = 0
          let fullWidth = 0
          if (node !== null) {
            const reduceMotion = typeof window.matchMedia === 'function'
              && window.matchMedia('(prefers-reduced-motion: reduce)').matches
            if (!reduceMotion) {
              const textNode = node.firstElementChild
              const active = node.getAttribute('data-marquee') === '1'
              // 走马灯时内层按全文宽度排，用 offsetWidth（不含右侧的复制文字）量全文宽；
              // 平时内层被限制在标签宽内，用 scrollWidth 量全文宽。
              const width = textNode === null
                ? node.scrollWidth
                : active ? textNode.offsetWidth : textNode.scrollWidth
              const overflow = width - node.clientWidth
              if (overflow > 1) distance = Math.ceil(overflow)
              fullWidth = width
            }
          }
          setMarquee((prev) => (
            prev.id === activeId && prev.distance === distance && prev.width === fullWidth
              ? prev
              : { id: activeId, distance, width: fullWidth }
          ))
        }, [activeId])
        // 每次渲染后重新量：标题文字或选中会话变化不一定改变盒尺寸。
        React.useEffect(() => { measureMarquee() })
        // 盒宽变化（窗口 / 侧栏拖动、展开折叠、其他标签出现）和减弱动效偏好变化时重新量。
        React.useEffect(() => {
          const node = activeLabelRef.current
          const observer = typeof ResizeObserver === 'function' && node !== null ? new ResizeObserver(measureMarquee) : null
          if (observer) observer.observe(node)
          window.addEventListener('resize', measureMarquee)
          const motion = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
          if (motion && typeof motion.addEventListener === 'function') motion.addEventListener('change', measureMarquee)
          let alive = true
          if (typeof document !== 'undefined' && document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
            document.fonts.ready.then(() => { if (alive) measureMarquee() }).catch(() => {})
          }
          return () => {
            alive = false
            if (observer) observer.disconnect()
            window.removeEventListener('resize', measureMarquee)
            if (motion && typeof motion.removeEventListener === 'function') motion.removeEventListener('change', measureMarquee)
          }
        }, [activeId, snapshot, expanded, config, measureMarquee])

        if (totalKnown === 0) {
            return h(React.Fragment, null, h('style', { 'data-dsh-titlebar-tabs': '' }, STYLE_TEXT))
        }
        // `>`：有溢出时出现；展开后仍然在（再点一次收回去）。
        const showMore = expanded || overflowRaw.length > 0
        const showHistory = history.length > 0 || closedRows.length > 0 || visible.length > 0
        const captionText = t(`caption.${config.caption}`)

        /**
         * 与左侧栏对齐：标题框从菜单锚点一直撑到侧栏右边界、文字右对齐，
         * 首个标签紧接在侧栏边线上（`.dsh-stabs__caption` 的负 margin 抵消 row 的 gap）。
         * 侧栏量不到（抽屉 / 收起 / 别的宿主）或留给标题的宽度不足时保持旧布局。
         */
        const alignToSidebar = variant === 'chrome' && anchorLeft !== null && sidebarEdge !== null
          && sidebarEdge - anchorLeft >= MIN_ALIGNED_CAPTION
        const style = variant === 'chrome' && anchorLeft !== null
          ? {
              left: `${anchorLeft}px`,
              ...(alignToSidebar ? { '--dsh-stabs-caption-w': `${sidebarEdge - anchorLeft}px` } : {}),
            }
          : undefined
        /**
         * 外观变量挂在包裹层上：标签条与弹出面板（display:contents 的子节点）都会继承。
         *   - 开头标题颜色，默认状态绿；
         *   - 选中会话条外框颜色，默认鲸尾蓝；
         *   - 字体大小：0 = 跟随应用（不写覆盖变量）：
         *       标题用 DSH 设置里的「字号大小」（body 上的 --dsh-content-font-size，CSS 兜底 14px）；
         *       会话标签与左侧栏会话行同字体（14px / 20px / 400，字体族跟随应用）。
         *     正数 = 固定 px，同时覆盖标题与会话标签/按钮的字号。
         */
        const appearance = {
          '--dsh-stabs-caption-color': config.captionColor,
          '--dsh-stabs-active-color': config.activeColor,
          ...(config.fontSize > FONT_SIZE_FOLLOW
            ? {
                '--dsh-stabs-caption-font-size': `${config.fontSize}px`,
                '--dsh-stabs-tab-font-size': `${config.fontSize}px`,
              }
            : {}),
        }

        const tabNodes = visible.map((row, index) => {
          const isActive = row.id === activeId
          const marqueeOn = isActive && marquee.id === activeId && marquee.distance > 0
          const marqueeCycle = marquee.width + 40
          const marqueeDuration = Math.max(4200, Math.min(18000, Math.round((marqueeCycle / 70) * 1000)))
          return h('div', {
          key: row.id,
          className: 'dsh-stabs__tab',
          'data-state': row.state,
          'data-active': isActive ? 'true' : undefined,
          'data-fresh': freshIds.has(row.id) ? '1' : undefined,
          style: freshIds.has(row.id) ? { animationDelay: `${Math.min(index, 8) * 26}ms` } : undefined,
          title: tooltipOf(row, t),
          role: 'button',
          tabIndex: 0,
          onClick: () => { openSession(row.id) },
          onKeyDown: (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            openSession(row.id)
          },
        },
        h(StateIcon, { state: row.state }),
        h('span', {
          className: 'dsh-stabs__label',
          'data-marquee': marqueeOn ? '1' : undefined,
          ref: isActive ? activeLabelRef : undefined,
          style: marqueeOn ? {
            '--dsh-stabs-marquee-duration': `${marqueeDuration}ms`,
          } : undefined,
        }, h('span', { className: 'dsh-stabs__labelText' },
          row.title,
          marqueeOn ? h('span', { className: 'dsh-stabs__labelGhost', 'aria-hidden': 'true' }, row.title) : null)),
        h('button', {
          type: 'button',
          className: 'dsh-stabs__close',
          title: t('tab.closeTitle'),
          'aria-label': t('tab.close'),
          onClick: (event) => {
            event.stopPropagation()
            closeTab(row.id)
          },
        }, h(CloseIcon)))
        })

        /** 一行可点的会话（∨ 面板里的三段共用）。 */
        const sessionButton = (row, keyPrefix) => h('button', {
          key: `${keyPrefix}-${row.id}`,
          type: 'button',
          className: 'dsh-stabs__menuRow',
          title: tooltipOf(row, t),
          onClick: () => { setMenuOpen(null); openSession(row.id) },
        },
        h(StateIcon, { state: row.state }),
        h('span', { className: 'dsh-stabs__menuLabel' }, row.title),
        row.workspace === '' ? null : h('span', { className: 'dsh-stabs__menuWorkspace' }, row.workspace))

        /**
         * `∨` 里按组列出隐藏的会话：放不下的（未展开时）+ 过去的 + 本次启动里已关闭的，
         * 按 id 去重，顺序即优先级；每组用自己的小标题，不再额外加一层总标题。
         */
        const onBar = new Set(visible.map((row) => row.id))
        const hiddenAll = []
        const seenHidden = new Set()
        const pushHidden = (row) => {
          if (row === null || row === undefined || onBar.has(row.id) || seenHidden.has(row.id)) return
          seenHidden.add(row.id)
          hiddenAll.push(row)
        }
        for (const row of (expanded ? [] : overflowRaw)) pushHidden(row)
        for (const row of history) pushHidden(row)
        for (const row of closedRows) pushHidden(row)

        const menuNodes = []
        if (menuOpen === 'history') {
          if (hiddenAll.length === 0) {
            menuNodes.push(h('div', {
              key: 'history-empty',
              className: 'dsh-stabs__menuEmpty',
            }, t('menu.empty')))
          }
          if (!expanded && overflowRaw.length > 0) {
            menuNodes.push(h('div', { key: 'g-overflow', className: 'dsh-stabs__menuGroup' }, t('menu.overflow')))
            for (const row of overflowRaw) menuNodes.push(sessionButton(row, 'o'))
          }
          // 过去的对话按本地日历日分组：今天 / 昨天 / M 月 D 日。
          let lastDay = null
          for (const row of history) {
            if (onBar.has(row.id)) continue
            const key = dayKeyOf(row.updatedAt)
            if (key !== lastDay) {
              lastDay = key
              menuNodes.push(h('div', { key: `day-${key}`, className: 'dsh-stabs__menuGroup' },
                dayLabelOf(row.updatedAt, now, t)))
            }
            menuNodes.push(sessionButton(row, 'h'))
          }
          if (closedRows.length > 0) {
            menuNodes.push(h('div', { key: 'sep', className: 'dsh-stabs__menuSep' }))
            menuNodes.push(h('div', { key: 'h-closed', className: 'dsh-stabs__menuGroup' }, t('menu.closed')))
            for (const row of closedRows) {
              if (onBar.has(row.id)) continue
              menuNodes.push(h('div', { key: `c-${row.id}`, className: 'dsh-stabs__menuRow' },
                h(StateIcon, { state: row.state }),
                h('span', { className: 'dsh-stabs__menuLabel', title: tooltipOf(row, t) }, row.title),
                h('button', {
                  type: 'button',
                  className: 'dsh-stabs__menuRestore',
                  title: t('menu.restoreTitle'),
                  onClick: (event) => { event.stopPropagation(); restoreTab(row.id) },
                }, t('menu.restore'))))
            }
          }
        }

        return h(React.Fragment, null,
          h('style', { 'data-dsh-titlebar-tabs': '' }, STYLE_TEXT),
          h('div', {
            ref: containerRef,
            className: 'dsh-stabs__root',
            style: appearance,
          },
          h('div', {
            className: `dsh-stabs dsh-stabs--${variant}`,
            style,
            'data-align': alignToSidebar ? 'sidebar' : undefined,
            role: 'toolbar',
            'aria-label': t('a11y.bar'),
          },
          h('div', { className: 'dsh-stabs__row' },
            captionText === '' && !alignToSidebar ? null : h('div', {
              key: 'caption',
              // 对齐模式下标题为空（配置成「不显示」）时只留一个占位框，别画出那条竖线。
              className: `dsh-stabs__caption${captionText === '' ? ' dsh-stabs__caption--empty' : ''}`,
              title: t('a11y.caption'),
            }, h('span', { className: 'dsh-stabs__captionText' }, captionText)),
            h('div', { className: 'dsh-stabs__tabs' }, tabNodes),
            showMore
              ? h('button', {
                ref: refs.overflow,
                type: 'button',
                className: 'dsh-stabs__more',
                title: expanded ? t('menu.less') : t('menu.more'),
                'aria-label': expanded ? t('menu.less') : t('menu.more'),
                'aria-expanded': expanded ? 'true' : 'false',
                onClick: () => { setMenuOpen(null); setExpanded((value) => !value) },
              },
              h(ChevronRightIcon),
              expanded || overflowRaw.length === 0
                ? null
                : h('span', { className: 'dsh-stabs__moreCount' }, String(overflowRaw.length)))
              : null,
            showHistory
              ? h('button', {
                ref: refs.history,
                type: 'button',
                className: 'dsh-stabs__history',
                title: t('menu.historyTitle', { n: config.historyDays }),
                'aria-label': t('menu.historyTitle', { n: config.historyDays }),
                'aria-expanded': menuOpen === 'history' ? 'true' : 'false',
                onClick: () => { setMenuOpen((value) => (value === 'history' ? null : 'history')) },
              }, h(ChevronDownIcon))
              : null)),
          menuOpen && box !== null
            ? h('div', {
              className: 'dsh-stabs__menu',
              'data-anchor': box.left === undefined ? 'right' : 'left',
              style: {
                top: `${box.top}px`,
                ...(box.left === undefined ? {} : { left: `${box.left}px` }),
                ...(box.right === undefined ? {} : { right: `${box.right}px` }),
                // 面板宽度与夹取用同一套数字，避免「按 330 夹、实际更窄」时留空隙。
                maxWidth: `${Math.min(330, Math.max(210, (typeof window === 'undefined' ? 1280 : window.innerWidth || 1280) - 24))}px`,
              },
              role: 'menu',
            }, menuNodes)
            : null))
      }

      TabsBar.displayName = `SessionTabsBar(${variant})`
      return TabsBar
    }

    // ── 插件详情页的设置区块 ───────────────────────────────────────────────────

    /** 徽章图标：内联 SVG，不依赖外网图片，深浅主题都跟着 currentColor 走。 */
    const BADGE_ICONS = {
      npm: h('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M1.763 0C.786 0 0 .786 0 1.763v20.474C0 23.214.786 24 1.763 24h20.474c.977 0 1.763-.786 1.763-1.763V1.763C24 .786 23.214 0 22.237 0zM5.13 5.323l13.837.019-.009 13.836h-3.464l.01-10.382h-3.456L12.04 19.17H5.113z' })),
      stars: h('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' })),
      dshfind: h('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z' })),
    }

    /** 徽章计数格式：0 → "0"，241 → "241"，5600 → "5.6k"，1400000 → "1.4M"。 */
    function formatBadgeCount(value) {
      if (value === undefined) return '…'
      if (value === null || typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '—'
      if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
      if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
      return String(Math.round(value))
    }

    /**
     * 生成设置面板组件（挂在 `plugins.bundle.config`，key = 包名）。
     * @param {object} deps 依赖：配置仓库、写入配置、文案。
     * @returns {Function} 组件。
     */
    function createSettingsPanel(deps) {
      const { configStore, setConfig } = deps
      function SettingsPanel() {
        const config = useSyncExternalStore(configStore.subscribe, configStore.getSnapshot)
        const t = deps.translate()
        const [stats, setStats] = React.useState({ npm: undefined, stars: undefined })
        React.useEffect(() => {
          let alive = true
          const load = async (url, key, pick) => {
            try {
              const response = await fetch(url, { headers: { Accept: 'application/json' } })
              if (!response.ok) throw new Error('bad status')
              const data = await response.json()
              const value = pick(data)
              if (!alive) return
              setStats((prev) => ({ ...prev, [key]: typeof value === 'number' && Number.isFinite(value) ? value : null }))
            } catch {
              if (alive) setStats((prev) => ({ ...prev, [key]: null }))
            }
          }
          load(NPM_DOWNLOADS_API, 'npm', (data) => data?.downloads)
          load(GITHUB_API, 'stars', (data) => data?.stargazers_count)
          return () => { alive = false }
        }, [])
        const visibleOptions = []
        for (let n = MIN_VISIBLE_TABS; n <= MAX_VISIBLE_TABS; n += 1) {
          visibleOptions.push(h('option', { key: n, value: String(n) }, t('cfg.unit', { n })))
        }
        const doneOptions = []
        for (let n = MIN_DONE_LIMIT; n <= MAX_DONE_LIMIT; n += 1) {
          doneOptions.push(h('option', { key: n, value: String(n) }, t('cfg.unit', { n })))
        }
        const historyOptions = []
        for (let n = MIN_HISTORY_DAYS; n <= MAX_HISTORY_DAYS; n += 1) {
          historyOptions.push(h('option', { key: n, value: String(n) }, t('cfg.days', { n })))
        }
        const captionOptions = CAPTION_CHOICES.map((id) => h('option', { key: id, value: id },
          id === 'none' ? t('cfg.captionNone') : t(`caption.${id}`)))
        const fontSizeOptions = [h('option', { key: 'follow', value: '0' }, t('cfg.fontSizeFollow'))]
        for (let n = MIN_FONT_SIZE; n <= MAX_FONT_SIZE; n += 1) {
          fontSizeOptions.push(h('option', { key: n, value: String(n) }, t('cfg.px', { n })))
        }
        /**
         * 颜色设置行：原生取色器 + 十六进制值 + 「恢复默认」按钮。
         * 取色器负责挑任意颜色；恢复按钮只在偏离默认色时可点。
         */
        const colorRow = (key, value, fallback) => h('div', { className: 'dsh-stabs-cfg__row' },
          h('span', { className: 'dsh-stabs-cfg__label' }, t(`cfg.${key}`)),
          h('span', { className: 'dsh-stabs-cfg__hint' }, t(`cfg.${key}Hint`)),
          h('div', { className: 'dsh-stabs-cfg__colorRow' },
            h('input', {
              className: 'dsh-stabs-cfg__color',
              type: 'color',
              value,
              'aria-label': t(`cfg.${key}`),
              'data-config-key': key,
              onChange: (event) => { setConfig({ [key]: event.target.value }) },
            }),
            h('span', { className: 'dsh-stabs-cfg__hex' }, value),
            h('button', {
              type: 'button',
              className: 'dsh-stabs-cfg__reset',
              disabled: value === fallback,
              title: t('cfg.resetTitle'),
              'data-reset-key': key,
              onClick: () => { setConfig({ [key]: fallback }) },
            }, t('cfg.reset'))))
        /** 插件信息卡的一行：左边标签，中间地址，右边外链箭头；整行可点。 */
        const infoLink = (label, value, href) => h('a', {
          className: 'dsh-stabs-cfg__link',
          href,
          target: '_blank',
          rel: 'noreferrer',
          title: href,
        },
        h('span', { className: 'dsh-stabs-cfg__linkLabel' }, label),
        h('span', { className: 'dsh-stabs-cfg__linkValue' }, value),
        h('span', { className: 'dsh-stabs-cfg__linkArrow', 'aria-hidden': 'true' }, '↗'))
        /** 盾牌式徽章：左半标签 + 右半计数，整枚可点；数据加载中显示 …，失败显示 —。 */
        const badgeLink = (kind, href, title, label, value) => h('a', {
          className: `dsh-stabs-cfg__badge dsh-stabs-cfg__badge--${kind}`,
          href,
          target: '_blank',
          rel: 'noreferrer',
          title,
        },
        h('span', { className: 'dsh-stabs-cfg__badgeSide' },
          h('span', { className: 'dsh-stabs-cfg__badgeIcon' }, BADGE_ICONS[kind]),
          label),
        h('span', { className: 'dsh-stabs-cfg__badgeSide dsh-stabs-cfg__badgeSide--value' }, value))
        return h(React.Fragment, null,
          h('style', { 'data-dsh-titlebar-tabs': '' }, STYLE_TEXT),
          h('div', { className: 'dsh-stabs-cfg' },
            h('h4', { className: 'dsh-stabs-cfg__title' }, t('cfg.title')),
            h('div', { className: 'dsh-stabs-cfg__about' },
              h('div', { className: 'dsh-stabs-cfg__aboutHead' },
                h('span', { className: 'dsh-stabs-cfg__aboutTitle' }, t('cfg.about')),
                h('a', {
                  className: 'dsh-stabs-cfg__aboutHint',
                  href: ISSUES_URL,
                  target: '_blank',
                  rel: 'noreferrer',
                  title: ISSUES_URL,
                }, t('cfg.aboutHint'))),
              h('div', { className: 'dsh-stabs-cfg__badges' },
                badgeLink('npm', NPM_URL, t('cfg.badgeNpmTitle'), t('cfg.badgeNpm'), formatBadgeCount(stats.npm)),
                badgeLink('stars', REPO_URL, t('cfg.badgeStarsTitle'), t('cfg.badgeStars'), formatBadgeCount(stats.stars)),
                badgeLink('dshfind', t('cfg.dshfindUrl'), t('cfg.dshfindUrl'), t('cfg.dshfind'), t('cfg.dshfindValue'))),
              h('div', { className: 'dsh-stabs-cfg__links' },
                infoLink(t('cfg.repo'), 'zhufei1000/dsh-titlebar-tabs', REPO_URL),
                infoLink(t('cfg.npm'), 'dsh-titlebar-tabs', NPM_URL),
                infoLink(t('cfg.pr'), t('cfg.prValue'), PULLS_URL))),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.caption')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.captionHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: config.caption,
                onChange: (event) => { setConfig({ caption: event.target.value }) },
              }, captionOptions)),
            colorRow('captionColor', config.captionColor, DEFAULT_CAPTION_COLOR),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.fontSize')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.fontSizeHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.fontSize),
                'data-config-key': 'fontSize',
                'aria-label': t('cfg.fontSize'),
                onChange: (event) => { setConfig({ fontSize: Number(event.target.value) }) },
              }, fontSizeOptions)),
            colorRow('activeColor', config.activeColor, DEFAULT_ACTIVE_COLOR),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.visible')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.visibleHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.visibleTabs),
                onChange: (event) => { setConfig({ visibleTabs: Number(event.target.value) }) },
              }, visibleOptions)),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.done')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.doneHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.doneLimit),
                onChange: (event) => { setConfig({ doneLimit: Number(event.target.value) }) },
              }, doneOptions)),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.history')),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.historyHint')),
              h('select', {
                className: 'dsh-stabs-cfg__select',
                value: String(config.historyDays),
                onChange: (event) => { setConfig({ historyDays: Number(event.target.value) }) },
              }, historyOptions)),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('label', { className: 'dsh-stabs-cfg__inline' },
                h('input', {
                  className: 'dsh-stabs-cfg__check',
                  type: 'checkbox',
                  checked: config.followSidebar !== false,
                  onChange: (event) => { setConfig({ followSidebar: event.target.checked === true }) },
                }),
                h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.follow'))),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.followHint'))),
            h('div', { className: 'dsh-stabs-cfg__row' },
              h('label', { className: 'dsh-stabs-cfg__inline' },
                h('input', {
                  className: 'dsh-stabs-cfg__check',
                  type: 'checkbox',
                  checked: config.attentionFirst === true,
                  onChange: (event) => { setConfig({ attentionFirst: event.target.checked === true }) },
                }),
                h('span', { className: 'dsh-stabs-cfg__label' }, t('cfg.attention'))),
              h('span', { className: 'dsh-stabs-cfg__hint' }, t('cfg.attentionHint')))))
      }
      SettingsPanel.displayName = 'SessionTabsSettings'
      return SettingsPanel
    }

    // ── 接线 ──────────────────────────────────────────────────────────────────

    /** 空快照：没有会话时组件渲染 null。 */
    const EMPTY_SNAPSHOT = Object.freeze({
      rows: [],
      visible: [],
      overflow: [],
      closedRows: [],
      history: [],
      currentId: undefined,
      total: 0,
      now: 0,
    })

    const plugin = {
      /** 硬依赖：会话列表、统一会话状态、插槽服务。 */
      inject: ['sessions', 'uiSession', 'slots'],
      apply(ctx) {
        /** 启动期的分阶段错误：不需要控制台也能从 `__DSH_SESSION_TABS__.errors()` 读到。 */
        const errors = []
        /** 启动早期就挂上的诊断壳：真正的 store 稍后填进来，这样「半路炸掉」也能查。 */
        const state = { rowsStore: null, configStore: null, closedStore: null }
        try {
          globalThis.__DSH_SESSION_TABS__ = {
            version: '0.4.1',
            errors: () => errors.slice(),
            snapshot: () => state.rowsStore?.getSnapshot(),
            history: () => state.rowsStore?.getSnapshot()?.history ?? [],
            config: () => state.configStore?.getSnapshot(),
            closed: () => state.closedStore?.getSnapshot(),
          }
        } catch {
          /* 忽略 */
        }
        try {
          const sessions = ctx.get?.('sessions') ?? ctx.sessions
          const uiSession = ctx.get?.('uiSession') ?? ctx.uiSession
          /**
           * 可选的会话状态子服务（未读判据）。
           *
           * 子服务在 Cordis 里有两种取法：挂在宿主服务上（`uiSession.sessionStatus`），或者按
           * 全名从容器里取（`uiSession.sessionStatus`）。两条都试，读不到就是读不到，
           * 绝不让它炸掉启动——顶多退化成「完成态一律当未读」。
           * @returns {object|undefined} 可订阅的状态源。
           */
          const sessionStatusOf = () => safeRead(uiSession, 'sessionStatus')
            ?? (() => {
              try {
                return ctx.get?.('uiSession.sessionStatus')
              } catch {
                return undefined
              }
            })()
          /** 可选的待交互子服务。 */
          const pendingOf = () => safeRead(uiSession, 'pendingInteractions')
          const configStore = createStore(normalizeConfig(readJson(CONFIG_KEY, null)))
          /**
           * 本次启动（页面加载）期间关掉的标签。只放内存，不读也不写 localStorage：
           * 刷新或重启后清空，那些会话按正常规则重新出现，不再列进「已关闭的会话」。
           */
          const closedStore = createStore({})
          const langStore = createStore(currentLanguage(ctx))
          const rowsStore = createStore(EMPTY_SNAPSHOT)
          state.rowsStore = rowsStore
          state.configStore = configStore
          state.closedStore = closedStore
          /** 本轮运行开始时间（内存态，不落盘：重启后按 updatedAt 重建即可）。 */
          const runStartedAt = new Map()
          /**
           * 本地「刚完成、还没看」记账。
           *
           * 官方 `sessionStatus.completionUnread` 是最准的来源，但它是另一个插件的子服务，
           * 可能取不到；而且官方对「你正看着的会话」故意不置位。这里自己盯**运行边沿**：
           * 从「在跑」变成「停了」、且不是当前主视图 → 记一笔；打开它就把这笔清掉。
           * 页面刚加载时不会有任何边沿，所以老会话不会被点成一片绿。
           */
          const unreadLedger = new Map()
          /** 上一轮每个会话是否在跑（只用于算边沿）。 */
          const lastRunning = new Map()

          const translate = () => translatorOf(langStore.getSnapshot())

          /**
           * 读工作区注册表快照：归档集合与工作区标题都在这上面（会话行里没有）。
           * @returns {object|undefined} `{ items, archivedSessionIds, … }`；拿不到时 undefined。
           */
          const workspaceSnapshot = () => {
            try {
              const store = ctx.get?.('uiWorkspace')?.workspaces?.list ?? ctx.get?.('workspaces')?.list
              return store?.getSnapshot?.()
            } catch {
              return undefined
            }
          }

          /** 已归档集合：拿不到时 null（= 不过滤）。 */
          const archivedIdsOf = () => {
            const snapshot = workspaceSnapshot()
            return Array.isArray(snapshot?.archivedSessionIds) ? snapshot.archivedSessionIds : null
          }

          /** 会话 → 工作区标题（悬停提示用），拿不到注册表时回落到 cwd 末段。 */
          const workspaceOf = (row) => workspaceIndexOf(workspaceSnapshot()?.items)(row)

          /** 侧栏揭示的序号守卫：新的一次点击让旧的等待循环立刻退出。 */
          let revealSeq = 0
          /** 揭示过程的调试轨迹（只有最近 40 条，供 `__DSH_SESSION_TABS__.revealLog()` 查）。 */
          const revealLog = []
          /** 插件卸载后停止等待循环。 */
          let disposed = false
          try {
            ctx.effect(() => () => { disposed = true }, `${NS}: reveal disposal`)
          } catch {
            /* 忽略 */
          }

          /** 当前主视图会话 id（与侧栏同一判据：retainedBy.mainView > 0）。 */
          const currentIdOf = () => {
            try {
              const snapshot = sessions?.list?.getSnapshot?.()
              const byId = snapshot?.byId
              if (byId === null || typeof byId !== 'object') return undefined
              for (const id of Object.keys(byId)) {
                if ((byId[id]?.retainedBy?.mainView ?? 0) > 0) return id
              }
            } catch {
              /* 忽略 */
            }
            return undefined
          }

          /** 重新推导顶栏行并广播。 */
          const recompute = () => {
            try {
              const list = sessions?.list?.getSnapshot?.() ?? {}
              const pending = pendingOf()?.getSnapshot?.() ?? new Map()
              const statuses = sessionStatusOf()?.getSnapshot?.() ?? new Map()
              const config = configStore.getSnapshot()
              const archivedIds = archivedIdsOf()
              const resolveWorkspace = workspaceIndexOf(workspaceSnapshot()?.items)
              const now = Date.now()
              trackRunStarts(runStartedAt, list, now, statuses)
              const currentId = currentIdOf()
              updateUnreadEdges(lastRunning, unreadLedger, list, currentId, now, statuses)
              const derived = deriveRows({
                list,
                pending,
                statuses,
                workspaceOf: resolveWorkspace,
                localUnread: unreadLedger,
                closedAt: closedStore.getSnapshot(),
                runStartedAt,
                archivedIds,
                config,
              })
              const { visible, overflow } = splitRows(derived.rows, config.visibleTabs)
              const onBar = new Set([...visible, ...overflow].map((row) => row.id))
              const history = deriveHistory({
                list,
                runStartedAt,
                closedAt: closedStore.getSnapshot(),
                archivedIds,
                workspaceOf: resolveWorkspace,
                onBar,
                days: config.historyDays,
                now,
                statuses,
              })
              rowsStore.set({
                // `rows` 是**未被显示条数截断**的全部行：`>` 展开时直接用它把隐藏的标签拉出来。
                rows: derived.rows,
                visible,
                overflow,
                closedRows: derived.closedRows,
                history,
                currentId,
                total: derived.rows.length,
                now,
              })
            } catch (error) {
              console.error(`[${NS}] 推导顶栏行失败`, error)
            }
          }

          /** 打开会话：官方受支持通道，切换主视图即跳转。 */
          const openSession = (sessionId) => {
            if (typeof sessionId !== 'string' || sessionId === '') return
            // 打开即视为看过：绿点当场消失，不用等下一次快照。
            if (unreadLedger.delete(sessionId)) recompute()
            try {
              const workspace = ctx.get?.('uiWorkspace')
              if (typeof workspace?.openSession === 'function') workspace.openSession(sessionId)
            } catch (error) {
              console.warn(`[${NS}] 打开会话失败：${sessionId}`, error)
            }
            if (configStore.getSnapshot().followSidebar) revealSessionInSidebar(sessionId)
          }

          /**
           * 「带我去看看这个会话」：把左侧栏滚到该会话行（尽量居中）。
           *
           * 官方那套 reveal 只挂在侧栏搜索结果点击上，`uiWorkspace.openSession()` 不碰列表，
           * 所以这里自己补一步：
           *   1. 逐帧等会话行渲染出来（刚切主视图时可能还没有）；
           *   2. 找到就 `scrollIntoView({ block: 'center' })`；
           *   3. 找不到说明它所在的工作区分组是折叠的 → 先点开头（`aria-expanded="false"`）展开，
           *      再等几帧；最后连行都没有就把分组标题滚到中间，至少让用户看见它在哪个工作区。
           * 连续点多个标签时只有最后一次有效（序号守卫），不会把列表来回拉。
           * @param {string} sessionId 目标会话。
           * @returns {void}
           */
          const revealSessionInSidebar = (sessionId) => {
            revealSeq += 1
            const seq = revealSeq
            const startedAt = Date.now()
            let attempts = 0
            let expandTried = false
            revealLog.push({ at: 'start', sessionId, seq, disposed })
            // 用定时器而不是 rAF：窗口在后台 / 被遮挡时 rAF 会被节流甚至完全不触发，
            // 而「点了标签就该看见侧栏动」不该受可见性影响。16ms 的粒度对这里足够。
            const schedule = (fn) => setTimeout(fn, 16)
            const step = () => {
              if (disposed || seq !== revealSeq) {
                revealLog.push({ at: 'bail', seq, disposed, current: revealSeq })
                return
              }
              attempts += 1
              try {
                const doc = typeof document === 'undefined' ? null : document
                const row = findRowByKey(doc, `${SESSION_ROW_PREFIX}${sessionId}`)
                revealLog.push({ at: 'step', attempts, found: row !== null })
                if (row !== null) {
                  scrollRowIntoView(row)
                  return
                }
                const workspaceId = owningWorkspaceIdOf(workspaceSnapshot(), sessionId)
                const groupRow = workspaceId === null || workspaceId === ''
                  ? null
                  : findRowByKey(doc, `${WORKSPACE_ROW_PREFIX}${workspaceId}`)
                if (groupRow !== null && !expandTried) {
                  // 分组折叠着 → 先展开一次，主视图的行才有机会渲染出来。
                  const toggle = groupRow.querySelector?.('[aria-expanded="false"]') ?? null
                  if (toggle !== null && typeof toggle.click === 'function') {
                    expandTried = true
                    toggle.click()
                  }
                }
                if (attempts >= REVEAL_MAX_ATTEMPTS || Date.now() - startedAt >= REVEAL_TIMEOUT_MS) {
                  if (groupRow !== null) scrollRowIntoView(groupRow)
                  return
                }
                schedule(step)
              } catch (error) {
                console.warn(`[${NS}] 侧栏定位失败（已忽略）`, error)
              }
            }
            schedule(step)
          }

          /** 关闭一个标签（会话本身不动）。 */
          const closeTab = (sessionId) => {
            if (typeof sessionId !== 'string' || sessionId === '') return
            const next = { ...closedStore.getSnapshot(), [sessionId]: Date.now() }
            closedStore.set(normalizeClosed(next))
            recompute()
          }

          /** 把一个被关闭的标签放回顶栏。 */
          const restoreTab = (sessionId) => {
            const current = closedStore.getSnapshot()
            if (typeof sessionId !== 'string' || !Object.hasOwn(current, sessionId)) return
            const next = { ...current }
            delete next[sessionId]
            closedStore.set(normalizeClosed(next))
            recompute()
          }

          /** 写配置：归一化 → 落盘 → 重算（唯一入口，避免「改了配置界面不动」）。 */
          const setConfig = (patch) => {
            const next = normalizeConfig({ ...configStore.getSnapshot(), ...(patch ?? {}) })
            configStore.set(next)
            writeJson(CONFIG_KEY, next)
            recompute()
          }

          const deps = {
            store: rowsStore,
            configStore,
            translate,
            openSession,
            closeTab,
            restoreTab,
            setConfig,
          }

          // 插槽注册放在**最前面**：标签条能不能出现只取决于这一步，数据接线再出问题也
          // 不能把它带下去。这正是 v2 第一版在真机上「一片空白」的原因——`uiSession.sessionStatus`
          // 的属性访问抛在注册之前，整段 apply 一起没了。
          const register = (name, options, Component) => {
            try {
              ctx.slots.inject(name, () => ctx.slots.register({ name, ...options }, Component))
            } catch (error) {
              errors.push({ stage: `register:${name}`, message: String(error?.message ?? error) })
              console.warn(`[${NS}] 注册插槽 ${name} 失败（已忽略）`, error)
            }
          }
          try {
            register('shell.overlay', { id: 'titlebar-tabs-chrome', order: 6 }, createTabsBar(deps, 'chrome'))
            register('conversation.header.leading', {}, createTabsBar(deps, 'header'))
            register('plugins.bundle.config', { key: NS }, createSettingsPanel(deps))
          } catch (error) {
            errors.push({ stage: 'register', message: String(error?.message ?? error) })
            console.warn(`[${NS}] 注册插槽失败（已忽略）`, error)
          }

          // 订阅：任何一条来源变化都合并成一次推导。`slots` 已由 inject 保证，
          // 其余服务都按「拿不到就跳过」处理，缺一个不影响标签条本身。
          try {
            ctx.effect(() => {
              const disposers = []
              const add = (source) => {
                try {
                  if (typeof source?.subscribe === 'function') disposers.push(source.subscribe(() => { recompute() }))
                } catch (error) {
                  console.warn(`[${NS}] 订阅失败`, error)
                }
              }
              add(safeRead(sessions, 'list'))
              add(pendingOf())
              add(sessionStatusOf())
              try {
                add(ctx.get?.('uiWorkspace')?.workspaces?.list ?? ctx.get?.('workspaces')?.list)
              } catch {
                /* 忽略：没有工作区服务时不做归档过滤 */
              }
              try {
                const locale = ctx.get?.('locale')
                if (typeof locale?.subscribe === 'function') {
                  disposers.push(locale.subscribe(() => { langStore.set(currentLanguage(ctx)) }))
                }
              } catch {
                /* 忽略 */
              }
              recompute()
              return () => {
                for (const dispose of disposers) {
                  try {
                    dispose()
                  } catch (error) {
                    console.warn(`[${NS}] 取消订阅失败`, error)
                  }
                }
              }
            }, `${NS}: subscriptions`)
          } catch (error) {
            errors.push({ stage: 'subscribe', message: String(error?.message ?? error) })
            console.warn(`[${NS}] 订阅失败（已忽略，标签条仍会显示）`, error)
          }
          // 订阅没装上时至少推导一次，让标签条有内容。
          try {
            recompute()
          } catch (error) {
            errors.push({ stage: 'recompute', message: String(error?.message ?? error) })
          }

          // 诊断入口：验证与排障时可以从控制台直接读当前快照 / 手动关闭恢复。
          try {
            globalThis.__DSH_SESSION_TABS__ = {
              version: '0.4.1',
              errors: () => errors.slice(),
              unread: () => [...unreadLedger.keys()],
              snapshot: () => rowsStore.getSnapshot(),
              history: () => rowsStore.getSnapshot().history ?? [],
              config: () => configStore.getSnapshot(),
              closed: () => closedStore.getSnapshot(),
              recompute,
              reveal: (sessionId) => revealSessionInSidebar(sessionId),
              revealLog: () => revealLog.slice(-40),
              closeTab,
              restoreTab,
              openSession,
              setConfig,
            }
          } catch {
            /* 忽略 */
          }
        } catch (error) {
          console.error(`[${NS}] 客户端半启动失败`, error)
        }
      },
    }

    // 模型层挂成不可枚举属性：Cordis 只会读 `apply` / `inject`，测试与排障能直接取到纯函数。
    Object.defineProperty(plugin, '__model', {
      value: {
        deriveRows,
        deriveHistory,
        splitRows,
        compareRows,
        normalizeConfig,
        normalizeClosed,
        trackRunStarts,
        updateUnreadEdges,
        isMarked,
        findRowByKey,
        owningWorkspaceIdOf,
        workspaceIndexOf,
        tooltipOf,
        dayKeyOf,
        dayLabelOf,
        groupOf,
        titleOf,
      },
      enumerable: false,
      writable: false,
      configurable: false,
    })

    return plugin
  },
})
