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
     * 判断会话是否置顶（Set / Map / 普通对象 / 数组都认）。
     * @param {unknown} pinned 置顶集合。
     * @param {string} id 会话 id。
     * @returns {boolean} 是否置顶。
     */
    function isPinned(pinned, id) {
      if (Array.isArray(pinned)) return pinned.includes(id)
      return isMarked(pinned, id)
    }

    /**
     * 归一化配置：任何坏值都回落到默认值，渲染层不必重复校验。
     * @param {unknown} value 读到的原始 JSON。
     * @returns {{schemaVersion: number, caption: string, captionColor: string, fontSize: number, activeColor: string, visibleTabs: number, doneLimit: number, historyDays: number, followSidebar: boolean, attentionFirst: boolean}} 归一化配置。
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
      const versioned = typeof source.schemaVersion === 'number'
        && Number.isFinite(source.schemaVersion)
        && source.schemaVersion >= CONFIG_SCHEMA_VERSION
      const rawCaptionColor = typeof source.captionColor === 'string'
        ? source.captionColor.trim().toLowerCase()
        : ''
      // 只有**未版本化的旧配置**里的 #22c55e 才视为 0.5.0 的旧默认绿并迁移；
      // 当前 schema 下用户主动重新选择 #22c55e 时原样保留。
      const captionColor = !versioned && rawCaptionColor === LEGACY_DEFAULT_CAPTION_COLOR
        ? DEFAULT_CAPTION_COLOR
        : normalizeColor(source.captionColor, DEFAULT_CAPTION_COLOR)
      // 0 = 跟随应用；正数夹进允许的字号范围；字符串 / 负数 / 空值都回落成跟随应用。
      const fontSize = typeof source.fontSize === 'number' && Number.isFinite(source.fontSize) && source.fontSize > 0
        ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.floor(source.fontSize)))
        : FONT_SIZE_FOLLOW
      return {
        schemaVersion: CONFIG_SCHEMA_VERSION,
        caption,
        captionColor,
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
     * 归一化置顶会话列表：只保留非空字符串、去重，并保留最近 PINNED_LIMIT 条。
     * @param {unknown} value 读到的原始 JSON。
     * @returns {string[]} 归一化后的置顶 id 列表。
     */
    function normalizePinned(value) {
      if (!Array.isArray(value)) return []
      const seen = new Set()
      const ids = []
      for (const raw of value) {
        if (typeof raw !== 'string') continue
        const id = raw.trim()
        if (id === '' || seen.has(id)) continue
        seen.add(id)
        ids.push(id)
      }
      return ids.slice(Math.max(0, ids.length - PINNED_LIMIT))
    }

    /**
     * 排序比较函数。
     *
     * 顺序（默认 `attentionFirst === false`）：
     *   1. 进行中：按 `startedAt` **降序**——越晚开始的那一轮越靠前（最近开始的在最左）；
     *   2. 等待选择：按最近活动倒序（刚弹出提示的更靠前）；
     *   3. 已完成：按最近活动倒序。
     *   已置顶的已完成已读会话单独排在未读之后、普通已读之前；
     *   进行中 / 等待选择 / 出错 / 未读即使置顶也保持各自的状态优先级。
     *
     * `attentionFirst === true` 时把 1、2 两组对调。同组内用 id 兜底，保证顺序稳定
     * （不会因为对象键顺序抖动而让 React key 乱跳）。
     * @param {object} left 左行。
     * @param {object} right 右行。
     * @param {boolean} attentionFirst 是否让「等待选择」优先。
     * @returns {number} 比较结果。
     */
    function compareRows(left, right, attentionFirst) {
      // 3.5 是「置顶的已读」组：排在未读（3）之后、普通已读（4）之前。
      const leftGroup = left.state === STATE_READ && left.pinned === true ? 3.5 : groupOf(left.state, attentionFirst)
      const rightGroup = right.state === STATE_READ && right.pinned === true ? 3.5 : groupOf(right.state, attentionFirst)
      const groupDelta = leftGroup - rightGroup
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
     * @param {unknown} [input.pinnedIds] 已置顶会话集合。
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
      pinnedIds,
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
          pinned: isPinned(pinnedIds, id),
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
        // 置顶会话永远保留，不占 doneLimit 名额，也不被「已完成」上限截掉。
        if (row.pinned === true) {
          capped.push(row)
          continue
        }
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
          state: runningOf(row, lookup(statuses, id)) ? STATE_RUNNING : STATE_READ,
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
     * 把行按固定窗口向前/向后移动一格。
     *
     * `<` / `>` 是分页滑条：每次只移动一个位置，不改变“顶栏同时显示几条”。
     * 窗口越界时夹到第一页/最后一页，保证列表缩短后不会停在空页。
     * @param {object[]} rows 排好序的行。
     * @param {number} start 当前窗口起点（可越界，函数内夹住）。
     * @param {number} limit 顶栏可见条数。
     * @returns {{start: number, visible: object[], before: object[], after: object[], maxStart: number}} 窗口。
     */
    function pageRows(rows, start, limit) {
      const list = Array.isArray(rows) ? rows : []
      const rawLimit = Number(limit)
      const count = Number.isFinite(rawLimit)
        ? Math.min(MAX_VISIBLE_TABS, Math.max(MIN_VISIBLE_TABS, Math.floor(rawLimit)))
        : DEFAULT_VISIBLE_TABS
      const maxStart = Math.max(0, list.length - count)
      const rawStart = Number(start)
      const index = Number.isFinite(rawStart)
        ? Math.min(maxStart, Math.max(0, Math.floor(rawStart)))
        : 0
      return {
        start: index,
        visible: list.slice(index, index + count),
        before: list.slice(0, index),
        after: list.slice(index + count),
        maxStart,
      }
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
        if (!runningOf(row, lookup(statuses, id))) continue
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
      const present = new Set()
      for (const [id, row] of Object.entries(byId)) {
        present.add(id)
        const wasRunning = lastRunning.get(id) === true
        const isRunning = runningOf(row, lookup(statuses, id))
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
      // 会话来来去去：清掉已经不在列表里的旧键，避免运行边沿表与本地未读记账无限增长。
      for (const id of lastRunning.keys()) {
        if (present.has(id)) continue
        lastRunning.delete(id)
        changed = true
      }
      for (const id of ledger.keys()) {
        if (present.has(id)) continue
        ledger.delete(id)
        changed = true
      }
      return changed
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
