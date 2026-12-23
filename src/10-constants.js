    /** 插件 id：locale 命名空间、日志标签、localStorage 键前缀都用它。 */
    const NS = 'dsh-titlebar-tabs'
    /** 配置存储键。 */
    const CONFIG_KEY = 'dsh-titlebar-tabs:config'
    const STATS_CACHE_KEY = 'dsh-titlebar-tabs:stats'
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
