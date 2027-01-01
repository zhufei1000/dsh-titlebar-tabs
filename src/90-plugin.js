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
        const state = { rowsStore: null, configStore: null, closedStore: null, pinnedStore: null }
        try {
          globalThis.__DSH_SESSION_TABS__ = {
            version: PLUGIN_VERSION,
            errors: () => errors.slice(),
            snapshot: () => state.rowsStore?.getSnapshot(),
            history: () => state.rowsStore?.getSnapshot()?.history ?? [],
            config: () => state.configStore?.getSnapshot(),
            closed: () => state.closedStore?.getSnapshot(),
            pinned: () => state.pinnedStore?.getSnapshot(),
          }
        } catch {
          /* 忽略 */
        }
        try {
          // 样式节点属于插件资源：在 apply 里注册，卸载时由 ctx.effect 移除；
          // 不在工厂/模块顶层直接改 document，避免热重载或禁用后留下孤儿节点。
          try {
            ctx.effect(() => ensureStyleElement(), `${NS}: styles`)
          } catch {
            ensureStyleElement()
          }
          const sessions = ctx.get?.('sessions') ?? ctx.sessions
          const uiSession = ctx.get?.('uiSession') ?? ctx.uiSession
          /**
           * 可选的会话状态子服务（未读判据）。
           *
           * 子服务在 Cordis 里有两种取法：按关联服务键从容器里取（0.4+ 是
           * `uiSession:sessionStatus`，旧版是 `uiSession.sessionStatus`），或挂在宿主服务上
           * 读属性（`uiSession.sessionStatus`）。三条都兜底，读不到就是读不到，绝不让它
           * 炸掉启动——顶多退化成「完成态一律当未读」。
           * @returns {object|undefined} 可订阅的状态源。
           */
          const sessionStatusOf = () => {
            try {
              const current = ctx.get?.('uiSession:sessionStatus')
              if (current !== undefined && current !== null) return current
            } catch {
              /* 忽略：旧版宿主可能没有冒号键 */
            }
            try {
              const legacy = ctx.get?.('uiSession.sessionStatus')
              if (legacy !== undefined && legacy !== null) return legacy
            } catch {
              /* 忽略：极旧宿主可能没有该子服务 */
            }
            // 仅作最后兜底；未 inject 子服务时 Cordis 会拒绝属性读取，safeRead 已捕获。
            return safeRead(uiSession, 'sessionStatus')
          }
          /** 可选的待交互子服务。 */
          const pendingOf = () => safeRead(uiSession, 'pendingInteractions')
          const rawConfig = readJson(CONFIG_KEY, null)
          const initialConfig = normalizeConfig(rawConfig)
          const configStore = createStore(initialConfig)
          // 把无版本 / 旧 schema 的已有配置迁移并立即写回：迁移只发生一次，
          // 之后用户再主动选择 #22c55e 时，schemaVersion 已是 1，不会再被改回中性色。
          if (rawConfig !== null && typeof rawConfig === 'object' && !Array.isArray(rawConfig)
            && !(typeof rawConfig.schemaVersion === 'number' && Number.isFinite(rawConfig.schemaVersion)
              && rawConfig.schemaVersion >= CONFIG_SCHEMA_VERSION)) {
            writeJson(CONFIG_KEY, initialConfig)
          }
          /**
           * 本次启动（页面加载）期间关掉的标签。只放内存，不读也不写 localStorage：
           * 刷新或重启后清空，那些会话按正常规则重新出现，不再列进「已关闭的会话」。
           */
          const closedStore = createStore({})
          const pinnedStore = createStore(normalizePinned(readJson(PINNED_KEY, [])))
          const langStore = createStore(currentLanguage(ctx))
          const rowsStore = createStore(EMPTY_SNAPSHOT)
          state.rowsStore = rowsStore
          state.configStore = configStore
          state.closedStore = closedStore
          state.pinnedStore = pinnedStore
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
              // 0.4+ 的工作区服务是 `workspaces`；`uiWorkspace.workspaces.list` 是旧版兜底。
              const store = ctx.get?.('workspaces')?.list ?? ctx.get?.('uiWorkspace')?.workspaces?.list
              return store?.getSnapshot?.()
            } catch {
              return undefined
            }
          }

          /** 侧栏揭示的序号守卫：新的一次点击让旧的等待循环立刻退出。 */
          let revealSeq = 0
          /** 揭示过程的调试轨迹；最多保留最近 80 条，`revealLog()` 对外返回最近 40 条。 */
          const revealLog = []
          const logReveal = (entry) => {
            revealLog.push(entry)
            if (revealLog.length > 80) revealLog.splice(0, revealLog.length - 80)
          }
          /** 插件卸载后停止等待循环。 */
          let disposed = false
          try {
            ctx.effect(() => () => { disposed = true }, `${NS}: reveal disposal`)
          } catch {
            /* 忽略 */
          }

          /** 当前主视图会话 id（与侧栏同一判据：retainedBy.mainView > 0）。 */
          const currentIdOf = (list = sessions?.list?.getSnapshot?.()) => {
            try {
              const byId = list?.byId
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
              const closedAt = closedStore.getSnapshot()
              const pinnedIds = new Set(pinnedStore.getSnapshot())
              const workspaceSnapshotValue = workspaceSnapshot()
              // 归档 id 转成 Set：否则每个会话都要对归档数组做一次 includes，O(会话数 × 归档数)。
              const archivedIds = Array.isArray(workspaceSnapshotValue?.archivedSessionIds)
                ? new Set(workspaceSnapshotValue.archivedSessionIds)
                : null
              const resolveWorkspace = workspaceIndexOf(workspaceSnapshotValue?.items)
              const now = Date.now()
              trackRunStarts(runStartedAt, list, now, statuses)
              const currentId = currentIdOf(list)
              updateUnreadEdges(lastRunning, unreadLedger, list, currentId, now, statuses)
              const derived = deriveRows({
                list,
                pending,
                statuses,
                workspaceOf: resolveWorkspace,
                localUnread: unreadLedger,
                closedAt,
                runStartedAt,
                archivedIds,
                pinnedIds,
                config,
              })
              const { visible, overflow } = splitRows(derived.rows, config.visibleTabs)
              const onBar = new Set([...visible, ...overflow].map((row) => row.id))
              const history = deriveHistory({
                list,
                runStartedAt,
                closedAt,
                archivedIds,
                workspaceOf: resolveWorkspace,
                onBar,
                days: config.historyDays,
                now,
                statuses,
              })
              rowsStore.set({
                // `rows` 是**未被显示条数截断**的全部行：UI 侧用 `<` / `>` 对已读组做分页。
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

          /**
           * 订阅回调用微任务合并：同一轮事件里 list / pending / status 连续变化时，
           * 只在一轮事件结束后推导一次；closeTab、setConfig 等用户动作仍用 recomputeNow 立即生效。
           */
          let recomputeQueued = false
          const recomputeNow = () => {
            recomputeQueued = false
            recompute()
          }
          const scheduleRecompute = () => {
            if (recomputeQueued || disposed) return
            recomputeQueued = true
            const flush = () => {
              if (!recomputeQueued) return
              recomputeQueued = false
              if (disposed) return
              recompute()
            }
            if (typeof queueMicrotask === 'function') queueMicrotask(flush)
            else if (typeof Promise === 'function') Promise.resolve().then(flush)
            else setTimeout(flush, 0)
          }

          /** 打开会话：官方受支持通道，切换主视图即跳转。 */
          const openSession = (sessionId) => {
            if (typeof sessionId !== 'string' || sessionId === '') return
            // 打开即视为看过：绿点当场消失，不用等下一次快照。
            if (unreadLedger.delete(sessionId)) recomputeNow()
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
            logReveal({ at: 'start', sessionId, seq, disposed })
            // 用定时器而不是 rAF：窗口在后台 / 被遮挡时 rAF 会被节流甚至完全不触发，
            // 而「点了标签就该看见侧栏动」不该受可见性影响。16ms 的粒度对这里足够。
            const schedule = (fn) => setTimeout(fn, 16)
            const step = () => {
              if (disposed || seq !== revealSeq) {
                logReveal({ at: 'bail', seq, disposed, current: revealSeq })
                return
              }
              attempts += 1
              try {
                const doc = typeof document === 'undefined' ? null : document
                const row = findRowByKey(doc, `${SESSION_ROW_PREFIX}${sessionId}`)
                logReveal({ at: 'step', attempts, found: row !== null })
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
            recomputeNow()
          }

          /** 把一个被关闭的标签放回顶栏。 */
          const restoreTab = (sessionId) => {
            const current = closedStore.getSnapshot()
            if (typeof sessionId !== 'string' || !Object.hasOwn(current, sessionId)) return
            const next = { ...current }
            delete next[sessionId]
            closedStore.set(normalizeClosed(next))
            recomputeNow()
          }

          /** 切换置顶：写 localStorage 并立即重排；会话本身不动。 */
          const togglePin = (sessionId) => {
            if (typeof sessionId !== 'string' || sessionId === '') return
            const current = pinnedStore.getSnapshot()
            const next = current.includes(sessionId)
              ? current.filter((id) => id !== sessionId)
              : [...current, sessionId]
            const normalized = normalizePinned(next)
            pinnedStore.set(normalized)
            writeJson(PINNED_KEY, normalized)
            recomputeNow()
          }

          /** 写配置：归一化 → 落盘 → 重算（唯一入口，避免「改了配置界面不动」）。 */
          const setConfig = (patch) => {
            const next = normalizeConfig({ ...configStore.getSnapshot(), ...(patch ?? {}) })
            configStore.set(next)
            writeJson(CONFIG_KEY, next)
            recomputeNow()
          }

          const deps = {
            store: rowsStore,
            configStore,
            langStore,
            translate,
            openSession,
            closeTab,
            restoreTab,
            togglePin,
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

          // 订阅：同一轮事件里的来源变化由 scheduleRecompute 合并成一次推导。`slots` 已由 inject 保证，
          // 其余服务都按「拿不到就跳过」处理，缺一个不影响标签条本身。
          try {
            ctx.effect(() => {
              const disposers = []
              const add = (source) => {
                try {
                  if (typeof source?.subscribe === 'function') disposers.push(source.subscribe(() => { scheduleRecompute() }))
                } catch (error) {
                  console.warn(`[${NS}] 订阅失败`, error)
                }
              }
              add(safeRead(sessions, 'list'))
              add(pendingOf())
              add(sessionStatusOf())
              const onStorage = (event) => {
                if (event.key !== CONFIG_KEY && event.key !== PINNED_KEY && event.key !== null) return
                if (event.key === CONFIG_KEY || event.key === null) {
                  configStore.set(normalizeConfig(readJson(CONFIG_KEY, null)))
                }
                if (event.key === PINNED_KEY || event.key === null) {
                  pinnedStore.set(normalizePinned(readJson(PINNED_KEY, [])))
                }
                recomputeNow()
              }
              try {
                window.addEventListener('storage', onStorage)
                disposers.push(() => window.removeEventListener('storage', onStorage))
              } catch {
                /* 忽略：单窗口宿主没有 storage 事件也不影响设置 */
              }
              try {
                add(ctx.get?.('workspaces')?.list ?? ctx.get?.('uiWorkspace')?.workspaces?.list)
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
              recomputeNow()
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
            recomputeNow()
          } catch (error) {
            errors.push({ stage: 'recompute', message: String(error?.message ?? error) })
          }

          // 诊断入口：验证与排障时可以从控制台直接读当前快照 / 手动关闭恢复。
          try {
            globalThis.__DSH_SESSION_TABS__ = {
              version: PLUGIN_VERSION,
              errors: () => errors.slice(),
              unread: () => [...unreadLedger.keys()],
              snapshot: () => rowsStore.getSnapshot(),
              history: () => rowsStore.getSnapshot().history ?? [],
              config: () => configStore.getSnapshot(),
              closed: () => closedStore.getSnapshot(),
              pinned: () => pinnedStore.getSnapshot(),
              recompute: recomputeNow,
              reveal: (sessionId) => revealSessionInSidebar(sessionId),
              revealLog: () => revealLog.slice(-40),
              closeTab,
              restoreTab,
              togglePin,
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
        pageRows,
        compareRows,
        normalizeConfig,
        normalizeClosed,
        normalizePinned,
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
