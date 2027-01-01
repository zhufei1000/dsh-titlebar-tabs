    /** 插件 id：locale 命名空间、日志标签、localStorage 键前缀都用它。 */
    const NS = 'dsh-titlebar-tabs'
    /** 当前客户端版本（构建时与 package.json 保持一致；设置面板用来判断是否有新版本）。 */
    const PLUGIN_VERSION = '0.6.3'
    /** 配置存储键。 */
    const CONFIG_KEY = 'dsh-titlebar-tabs:config'
    /** 置顶会话 id 列表的存储键（与配置分开，避免把动态会话 id 混进 schema 配置）。 */
    const PINNED_KEY = 'dsh-titlebar-tabs:pinned'
    /** 置顶列表上限，防止长期使用后 localStorage 无限增长。 */
    const PINNED_LIMIT = 100
    /**
     * 配置结构版本：0（无字段）= 0.5.0/0.5.1 的未版本化配置；
     * 1 起允许区分「旧版默认绿」与「用户在当前版本主动选择绿色」。
     */
    const CONFIG_SCHEMA_VERSION = 1
    const STATS_CACHE_KEY = 'dsh-titlebar-tabs:stats:v3'
    const STATS_CACHE_TTL = 10 * 60 * 1000
    const STATS_TIMEOUT_MS = 8000
    /** 失败后的短退避：避免离线 / GitHub 限流时每次打开设置都重打接口。 */
    const STATS_FAILURE_BACKOFF_MS = 30 * 1000
    let lastStatsFailureAt = 0
    /** 「已关闭标签」只保留在本次启动的内存里，最多留多少条（防止无限增长）。 */
    const CLOSED_LIMIT = 200
    /** 插件仓库、Issue / PR、npm 包页：设置面板里给用户直接点。 */
    const REPO_URL = 'https://github.com/zhufei1000/dsh-titlebar-tabs'
    const ISSUES_URL = `${REPO_URL}/issues`
    const PULLS_URL = `${REPO_URL}/pulls`
    const NPM_URL = 'https://www.npmjs.com/package/dsh-titlebar-tabs'
    /** npm 最新版本接口：设置卡片据此判断是否展示「新版本已发布」提示。 */
    const NPM_LATEST_VERSION_API = 'https://registry.npmjs.org/dsh-titlebar-tabs/latest'
    /**
     * 近 18 个月下载量接口，和 README 徽章 shields.io/npm/d18m（dsh-context 同款）对齐。
     * npm 的 last-month 是 30 天窗口且通常止于前天，无法直接和 d18m 徽章对比；
     * 这里用区间端点，截止到 UTC 昨天，窗口起点按 18 个日历月回退。
     */
    function npmDownloadsApiUrl(now = Date.now()) {
      const end = new Date(now)
      const endDate = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 1))
      const startYear = endDate.getUTCFullYear()
      const startMonth = endDate.getUTCMonth() - 18
      // 月末对齐：31 号回退到没有 31 号的月份时夹到该月最后一天，而不是让 Date 溢出到下个月。
      const lastDay = new Date(Date.UTC(startYear, startMonth + 1, 0)).getUTCDate()
      const startDate = new Date(Date.UTC(
        startYear,
        startMonth,
        Math.min(endDate.getUTCDate(), lastDay),
      ))
      const fmt = (date) => date.toISOString().slice(0, 10)
      return `https://api.npmjs.org/downloads/point/${fmt(startDate)}:${fmt(endDate)}/dsh-titlebar-tabs`
    }
    /** 徽章实时数据源（都允许跨域 GET；取不到时徽章只显示占位值，链接照常可点）。 */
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
    /** 标题默认颜色：中性灰蓝；实际渲染跟随主题的 `label-secondary`。 */
    const DEFAULT_CAPTION_COLOR = '#8b95a5'
    /** 0.5.0 及以前的默认标题绿色；读取旧配置时迁移到新的中性默认。 */
    const LEGACY_DEFAULT_CAPTION_COLOR = '#22c55e'
    /** 选中会话条默认外框颜色：鲸尾蓝（与 `--dsw-static-deepseek-500` 相同）。 */
    const DEFAULT_ACTIVE_COLOR = '#4176e6'
    /** 字体大小「跟随应用」的取值：0 表示不覆盖，继承宿主字号。 */
    const FONT_SIZE_FOLLOW = 0
    /** 自定义字号的允许范围（px）。 */
    const MIN_FONT_SIZE = 9
    const MAX_FONT_SIZE = 20
