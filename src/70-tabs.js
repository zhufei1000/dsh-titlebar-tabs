    // ── 顶部标签条 ────────────────────────────────────────────────────────────

    /**
     * 生成顶部标签条组件。
     * @param {object} deps 依赖：`store`（行快照）、`config`（配置仓库）、动作与文案。
     * @param {'chrome'|'header'} variant 渲染位置。
     * @returns {Function} 组件。
     */
    function createTabsBar(deps, variant) {
      const { store, configStore, langStore, closeTab, restoreTab, openSession, togglePin } = deps

      /**
       * 面板定位：贴到当前打开它的那个按钮下方，并**朝右展开**（“慢慢往右显示”）；
       * 右边放不下时退回右对齐，绝不让面板跑出窗口。
       * @param {boolean} open 面板是否打开。
       * @param {object} historyRef `∨` 按钮的 ref（`>` 不是面板，不参与定位）。
       * @returns {{top: number, left?: number, right?: number}|null} 位置。
       */
      function useMenuPlacement(open, historyRef) {
        const [box, setBox] = React.useState(null)
        React.useEffect(() => {
          if (!open) return () => {}
          const measure = () => {
            const node = historyRef.current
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
        }, [open, historyRef])
        return box
      }

      /** 点外面 / 按 Esc 关闭面板；Esc 关闭时把焦点还给触发按钮。 */
      function useDismiss(open, close, restoreFocus) {
        const ref = React.useRef(null)
        React.useEffect(() => {
          if (!open) return () => {}
          const onPointerDown = (event) => {
            const root = ref.current
            if (root !== null && event.target instanceof Node && root.contains(event.target)) return
            close()
          }
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              close()
              if (typeof restoreFocus === 'function') restoreFocus()
            }
          }
          document.addEventListener('pointerdown', onPointerDown, true)
          document.addEventListener('keydown', onKeyDown, true)
          return () => {
            document.removeEventListener('pointerdown', onPointerDown, true)
            document.removeEventListener('keydown', onKeyDown, true)
          }
        }, [open, close, restoreFocus])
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
          let resizeObserver = null
          let observedMenu = null
          let reconnectTimer = null
          let stopAfter = 0
          let stopped = false
          const attach = (menu) => {
            if (menu === null || menu === observedMenu) return
            try { resizeObserver?.disconnect?.() } catch { /* 忽略 */ }
            observedMenu = menu
            resizeObserver = null
            if (typeof ResizeObserver === 'function') {
              try {
                resizeObserver = new ResizeObserver(() => { measure() })
                resizeObserver.observe(menu)
              } catch {
                resizeObserver = null
              }
            }
          }
          const measure = () => {
            if (stopped) return false
            try {
              const menu = document.querySelector('[data-windows-menu]')
              const rect = menu?.getBoundingClientRect?.()
              if (rect !== undefined && rect !== null && rect.right > 0) {
                attach(menu)
                setLeft(Math.round(rect.right) + 10)
                return true
              }
              if (observedMenu !== null && observedMenu.isConnected !== true) {
                try { resizeObserver?.disconnect?.() } catch { /* 忽略 */ }
                observedMenu = null
                resizeObserver = null
              }
            } catch {
              /* 忽略：回落到 CSS 里的默认左锚点 */
            }
            return false
          }
          const tick = () => {
            raf = null
            if (stopped) return
            if (measure()) return
            if (stopAfter <= 0) return
            stopAfter -= 1
            raf = window.requestAnimationFrame(tick)
          }
          // 顶栏菜单由 preload 注入，可能比本插件晚出现：先试 60 帧（约 1 秒）。
          stopAfter = 60
          raf = window.requestAnimationFrame(tick)
          // 菜单被 preload 替换或 late mount 时，定期重新发现，不让锚点永久停在旧位置。
          reconnectTimer = window.setInterval(() => {
            if (stopped) return
            if (observedMenu === null || observedMenu.isConnected !== true) measure()
          }, 1000)
          window.addEventListener('resize', measure)
          return () => {
            stopped = true
            if (raf !== null) window.cancelAnimationFrame(raf)
            if (reconnectTimer !== null) window.clearInterval(reconnectTimer)
            window.removeEventListener('resize', measure)
            try { resizeObserver?.disconnect?.() } catch { /* 忽略 */ }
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
          let resizeObserver = null
          let stopAfter = 0
          let frame = null
          let reconnectTimer = null
          let stopped = false
          const observeFrame = (next) => {
            if (stopped) return
            if (next === frame) return
            try { observer?.disconnect?.() } catch { /* 忽略 */ }
            try { resizeObserver?.disconnect?.() } catch { /* 忽略 */ }
            frame = next
            resizeObserver = null
            if (frame !== null && observer !== null) {
              observer.observe(frame, {
                attributes: true,
                attributeFilter: ['style', 'class', 'data-sidebar-collapsed', 'data-sidebar-drawer', 'data-dragging', 'data-animating'],
              })
            }
            if (frame !== null && typeof ResizeObserver === 'function') {
              try {
                resizeObserver = new ResizeObserver(schedule)
                resizeObserver.observe(frame)
              } catch {
                resizeObserver = null
              }
            }
          }
          const read = () => {
            if (stopped) return null
            try {
              if (frame === null || frame.isConnected !== true) {
                observeFrame(document.querySelector('[data-shell-overlay]')?.parentElement ?? null)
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
            if (stopped) return
            const value = read()
            setEdge((old) => (old === value ? old : value))
          }
          const schedule = () => {
            if (stopped) return
            if (timer !== null) return
            timer = window.setTimeout(commit, 16)
          }
          // 用定时器而不是 rAF：窗口在后台 / 被遮挡时 rAF 会被节流甚至不触发，
          // 但侧栏拖宽、折叠的跟随不该受可见性影响；16ms 的合并粒度对这里足够。
          // 布局帧可能比本插件晚挂载：找到之前每 16ms 试一次，最多 60 次。
          const tick = () => {
            if (stopped) return
            commit()
            if (frame !== null || stopAfter <= 0) return
            stopAfter -= 1
            timer = window.setTimeout(tick, 16)
          }
          try {
            if (typeof MutationObserver === 'function') {
              observer = new MutationObserver(schedule)
              observeFrame(document.querySelector('[data-shell-overlay]')?.parentElement ?? null)
            }
          } catch {
            observer = null
          }
          window.addEventListener('resize', schedule)
          // 布局帧被 DSH 替换（重挂载/HMR）时，旧的 observer 不会收到通知；定期重连。
          reconnectTimer = window.setInterval(() => {
            if (stopped) return
            if (frame === null || frame.isConnected !== true) schedule()
          }, 1000)
          stopAfter = 60
          timer = window.setTimeout(tick, 16)
          return () => {
            stopped = true
            window.removeEventListener('resize', schedule)
            if (timer !== null) window.clearTimeout(timer)
            if (reconnectTimer !== null) window.clearInterval(reconnectTimer)
            try { observer?.disconnect?.() } catch { /* 忽略 */ }
            try { resizeObserver?.disconnect?.() } catch { /* 忽略 */ }
          }
        }, [])
        return edge
      }

      function TabsBar() {
        const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
        const config = useSyncExternalStore(configStore.subscribe, configStore.getSnapshot)
        // 语言切换时重渲染，让标题、tooltip 与无障碍文案立刻跟上；数据快照本身没有变。
        useSyncExternalStore(langStore.subscribe, langStore.getSnapshot)
        const t = deps.translate()
        const [menuOpen, setMenuOpen] = React.useState(null)
        /** 分页窗口起点：`<` / `>` 每次只移动一格，不改变可见条数。 */
        const [pageStart, setPageStart] = React.useState(0)
        /** 分页方向：新进入的标签从对应方向滑入。 */
        const pageDirRef = React.useRef('next')
        /** 第一次翻页前冻结优先标签的实际宽度，避免 flex 重新分配导致它们变宽 / 变窄。 */
        const [priorityWidths, setPriorityWidths] = React.useState({})
        const anchorLeft = useTitlebarAnchor()
        const sidebarEdge = useSidebarEdge()
        const barRef = React.useRef(null)
        const refs = React.useMemo(() => ({ history: React.createRef() }), [])
        const tabElsRef = React.useRef(new Map())
        const box = useMenuPlacement(menuOpen !== null, refs.history)
        const closeMenu = React.useCallback(() => { setMenuOpen(null) }, [])
        const restoreMenuFocus = React.useCallback(() => {
          refs.history.current?.focus?.()
        }, [refs])
        const menuRef = React.useRef(null)
        const menuFocusedRef = React.useRef(false)
        React.useEffect(() => {
          if (menuOpen === null) {
            menuFocusedRef.current = false
            return
          }
          if (box === null || menuFocusedRef.current) return
          const first = menuRef.current?.querySelector?.('button')
          if (first !== null && first !== undefined) {
            menuFocusedRef.current = true
            first.focus()
          } else if (menuRef.current) {
            menuFocusedRef.current = true
            menuRef.current.focus()
          }
        }, [menuOpen, box])
        // 关闭判据挂在**外层包裹**上：标签条和面板都在里面，点面板里任意一处都不会被当成「点外面」。
        const containerRef = useDismiss(menuOpen !== null, closeMenu, restoreMenuFocus)

        const rows = snapshot?.rows ?? []
        const all = rows
        const limit = Math.max(1, config.visibleTabs)
        // 进行中 / 等待选择 / 出错 / 未读 / 已置顶永远留在条上；分页只翻“已完成且已读且未置顶”这一组。
        const priorityRows = all.filter((row) => row.state !== STATE_READ || row.pinned === true)
        const readRows = all.filter((row) => row.state === STATE_READ && row.pinned !== true)
        const readLimit = Math.max(1, limit - priorityRows.length)
        const page = pageRows(readRows, pageStart, readLimit)
        const visible = [...priorityRows, ...page.visible]
        const hiddenRaw = [...page.before, ...page.after]
        const closedRows = snapshot?.closedRows ?? []
        const history = snapshot?.history ?? []
        const now = Number.isFinite(snapshot?.now) ? snapshot.now : Date.now()
        const totalKnown = all.length + closedRows.length + history.length
        React.useEffect(() => {
          setPageStart((prev) => (prev === page.start ? prev : page.start))
        }, [page.start])
        React.useEffect(() => {
          const node = barRef.current
          if (!node || typeof ResizeObserver === 'undefined') return undefined
          let lastWidth = node.getBoundingClientRect().width
          const observer = new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect?.width ?? node.getBoundingClientRect().width
            if (Math.abs(width - lastWidth) < 0.5) return
            lastWidth = width
            setPriorityWidths({})
          })
          observer.observe(node)
          return () => { observer.disconnect() }
        }, [])

        /**
         * 选中的会话标签如果标题显示不全，就让文字在标签内来回滚动（走马灯）；其它标签保持省略号。
         * 用内层文字块的 `scrollWidth`（全文宽）减去标签的 `clientWidth`（可见宽）得到滚动距离。
         * 这几个 Hook 同样要在下面的提前 return 之前：冷启动快照先空后有，Hook 数量不能变。
         */
        const activeId = snapshot?.currentId ?? null
        const activeLabelRef = React.useRef(null)
        const [focusId, setFocusId] = React.useState(null)
        const tabButtonRefs = React.useRef(new Map())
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
        // 每次渲染后的 effect 已经会重新测量；这里只在真正改变被观察节点或布局配置时重绑 observer，
        // 不再因为每次会话状态快照更新而 disconnect / reconnect。
        }, [activeId, config, page.start, measureMarquee])

        if (totalKnown === 0) {
            return null
        }
        // `<` / `>`：分页滑条；不能往前/往后时按钮消失。
        const showPrev = page.start > 0
        const showNext = page.start < page.maxStart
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
         *   - 开头标题颜色：默认跟随主题次级文字色，只有用户自定义时才用 --dsh-stabs-caption-color；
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

        const rovingId = visible.some((row) => row.id === focusId)
          ? focusId
          : visible.some((row) => row.id === activeId)
            ? activeId
            : visible[0]?.id
        const focusTabAt = (index) => {
          const row = visible[index]
          if (row === undefined) return
          const node = tabButtonRefs.current.get(row.id)
          if (node !== null && node !== undefined) {
            setFocusId(row.id)
            node.focus()
          }
        }
        const closeAndFocus = (row) => {
          const index = visible.findIndex((item) => item.id === row.id)
          const next = visible[index + 1] ?? visible[index - 1]
          closeTab(row.id)
          window.setTimeout(() => {
            const node = tabButtonRefs.current.get(next?.id)
            if (node !== undefined) node.focus()
            else if (refs.history.current !== null) refs.history.current.focus()
            else barRef.current?.focus?.()
          }, 0)
        }
        const openAndFocus = (row) => {
          setMenuOpen(null)
          openSession(row.id)
          window.setTimeout(() => {
            const node = tabButtonRefs.current.get(row.id)
            if (node !== undefined) {
              setFocusId(row.id)
              node.focus()
            } else if (refs.history.current !== null) {
              refs.history.current.focus()
            } else {
              barRef.current?.focus?.()
            }
          }, 0)
        }
        const restoreAndFocus = (row) => {
          restoreTab(row.id)
          window.setTimeout(() => {
            const first = menuRef.current?.querySelector?.('button')
            if (first !== null && first !== undefined) first.focus()
            else refs.history.current?.focus?.()
          }, 0)
        }
        const onTabKeyDown = (event, row) => {
          const index = visible.findIndex((item) => item.id === row.id)
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault()
            if (visible.length === 0) return
            const delta = event.key === 'ArrowRight' ? 1 : -1
            focusTabAt((index + delta + visible.length) % visible.length)
            return
          }
          if (event.key === 'Home') {
            event.preventDefault()
            focusTabAt(0)
            return
          }
          if (event.key === 'End') {
            event.preventDefault()
            focusTabAt(visible.length - 1)
            return
          }
          if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault()
            closeAndFocus(row)
          }
        }

        const freezePriorityWidths = () => {
          if (Object.keys(priorityWidths).length > 0) return
          const next = {}
          for (const row of priorityRows) {
            const node = tabElsRef.current.get(row.id)
            if (node) next[row.id] = node.getBoundingClientRect().width
          }
          if (Object.keys(next).length > 0) setPriorityWidths(next)
        }
        const goPage = (delta) => {
          const next = page.start + delta
          if (next < 0 || next > page.maxStart) return
          freezePriorityWidths()
          pageDirRef.current = delta > 0 ? 'next' : 'prev'
          setMenuOpen(null)
          setPageStart(next)
        }
        const prevButton = () => h('button', {
          key: 'pager-prev',
          type: 'button',
          className: 'dsh-stabs__prev',
          title: t('menu.prev'),
          'aria-label': t('menu.prev'),
          onClick: () => { goPage(-1) },
        }, h(ChevronLeftIcon))
        const tabNodes = []
        let readDividerShown = false
        let pinnedDividerShown = false
        let prevRendered = false
        visible.forEach((row, index) => {
          const isReadRow = row.state === STATE_READ && row.pinned !== true
          const isPinned = row.pinned === true
          if (!pinnedDividerShown && isPinned && row.state === STATE_READ) {
            pinnedDividerShown = true
            tabNodes.push(h('span', {
              key: 'pinned-divider',
              className: 'dsh-stabs__pinnedDivider',
              'aria-hidden': 'true',
            }, h('span', { className: 'dsh-stabs__pinnedDividerLine' }), h(PinnedGroupIcon)))
          }
          if (!readDividerShown && isReadRow) {
            readDividerShown = true
            tabNodes.push(h('span', {
              key: 'read-divider',
              className: 'dsh-stabs__divider',
              'aria-hidden': 'true',
            }))
            if (showPrev) {
              tabNodes.push(prevButton())
              prevRendered = true
            }
          }
          const isActive = row.id === activeId
          const marqueeOn = isActive && marquee.id === activeId && marquee.distance > 0
          const marqueeCycle = marquee.width + 40
          const marqueeDuration = Math.max(4200, Math.min(18000, Math.round((marqueeCycle / 70) * 1000)))
          tabNodes.push(h('div', {
          key: isReadRow ? `${row.id}:${page.start}` : row.id,
          className: 'dsh-stabs__tab',
          'data-state': row.state,
          'data-read': isReadRow ? '1' : undefined,
          'data-priority': isReadRow ? undefined : '1',
          'data-pinned': isPinned ? '1' : undefined,
          'data-active': isActive ? 'true' : undefined,
          ref: (node) => {
            if (isReadRow) return
            if (node) tabElsRef.current.set(row.id, node)
            else tabElsRef.current.delete(row.id)
          },
          style: (() => {
            const frozenWidth = isReadRow ? undefined : priorityWidths[row.id]
            const style = frozenWidth === undefined ? {} : {
              flex: `0 0 ${frozenWidth}px`,
              width: `${frozenWidth}px`,
              boxSizing: 'border-box',
            }
            if (row.state === STATE_RUNNING) style['--dsh-stabs-phase'] = RUNNING_ANIMATION_PHASE
            return Object.keys(style).length === 0 ? undefined : style
          })(),
          title: tooltipOf(row, t),
          onClick: () => { openSession(row.id) },
        },
        h('button', {
          type: 'button',
          className: 'dsh-stabs__tabMain',
          role: 'tab',
          'aria-selected': isActive ? 'true' : 'false',
          'aria-label': row.workspace === ''
            ? t('a11y.tab', { title: row.title, state: t(`state.${row.state}`) })
            : t('a11y.tabWorkspace', {
                tab: t('a11y.tab', { title: row.title, state: t(`state.${row.state}`) }),
                workspace: row.workspace,
              }),
          tabIndex: row.id === rovingId ? 0 : -1,
          ref: (node) => {
            if (node === null) tabButtonRefs.current.delete(row.id)
            else tabButtonRefs.current.set(row.id, node)
          },
          onFocus: () => { setFocusId(row.id) },
          onKeyDown: (event) => { onTabKeyDown(event, row) },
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
          marqueeOn ? h('span', { className: 'dsh-stabs__labelGhost', 'aria-hidden': 'true' }, row.title) : null))),
        isPinned ? h('span', {
          className: 'dsh-stabs__pinnedMark',
          'aria-hidden': 'true',
        }, h(PinIcon, { filled: true })) : null,
        h('button', {
          type: 'button',
          className: 'dsh-stabs__pinToggle',
          'data-pinned': isPinned ? '1' : undefined,
          title: isPinned ? t('tab.unpinTitle') : t('tab.pinTitle'),
          'aria-label': isPinned
            ? t('tab.unpinAria', { title: row.title })
            : t('tab.pinAria', { title: row.title }),
          'aria-pressed': isPinned ? 'true' : 'false',
          onClick: (event) => {
            event.stopPropagation()
            if (typeof togglePin === 'function') togglePin(row.id)
          },
        }, h(PinIcon, { filled: isPinned })),
        h('button', {
          type: 'button',
          className: 'dsh-stabs__close',
          title: t('tab.closeTitle'),
          'aria-label': `${t('tab.close')} ${row.title}`,
          tabIndex: row.id === rovingId ? 0 : -1,
          onClick: (event) => {
            event.stopPropagation()
            closeAndFocus(row)
          },
        }, h(CloseIcon))))
        })
        // 没有已读分组可依附时，仍把回退按钮放在标签条开头，保证分页不会变成单向。
        if (showPrev && !prevRendered) tabNodes.unshift(prevButton())

        /** 一行可点的会话（∨ 面板里的三段共用）。 */
        const sessionButton = (row, keyPrefix) => h('button', {
          key: `${keyPrefix}-${row.id}`,
          type: 'button',
          className: 'dsh-stabs__menuRow',
          title: tooltipOf(row, t),
          onClick: () => { openAndFocus(row) },
        },
        h(StateIcon, { state: row.state }),
        h('span', { className: 'dsh-stabs__menuLabel' }, row.title),
        row.workspace === '' ? null : h('span', { className: 'dsh-stabs__menuWorkspace' }, row.workspace))

        /**
         * `∨` 里按组列出隐藏的会话：当前页之外的 + 过去的 + 本次启动里已关闭的，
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
        for (const row of hiddenRaw) pushHidden(row)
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
          if (hiddenRaw.length > 0) {
            menuNodes.push(h('div', { key: 'g-overflow', className: 'dsh-stabs__menuGroup' }, t('menu.overflow')))
            for (const row of hiddenRaw) menuNodes.push(sessionButton(row, 'o'))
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
                  'aria-label': `${t('menu.restoreTitle')} ${row.title}`,
                  onClick: (event) => { event.stopPropagation(); restoreAndFocus(row) },
                }, t('menu.restore'))))
            }
          }
        }

        return h(React.Fragment, null,
          h('div', {
            ref: containerRef,
            className: 'dsh-stabs__root',
            style: appearance,
          },
          h('div', {
            ref: barRef,
            className: `dsh-stabs dsh-stabs--${variant}`,
            style,
            'data-align': alignToSidebar ? 'sidebar' : undefined,
            'data-caption-custom': config.captionColor === DEFAULT_CAPTION_COLOR ? undefined : '1',
            role: 'group',
            'aria-label': t('a11y.bar'),
            tabIndex: -1,
          },
          h('div', { className: 'dsh-stabs__row' },
            captionText === '' && !alignToSidebar ? null : h('div', {
              key: 'caption',
              // 对齐模式下标题为空（配置成「不显示」）时只留一个占位框，别画出那条竖线。
              className: `dsh-stabs__caption${captionText === '' ? ' dsh-stabs__caption--empty' : ''}`,
              title: t('a11y.caption'),
            }, h('span', { className: 'dsh-stabs__captionText' }, captionText)),
            h('div', {
              className: 'dsh-stabs__tabs',
              role: 'tablist',
              'aria-label': t('a11y.tabs'),
              'data-page-dir': pageDirRef.current,
            }, tabNodes),
            showNext
              ? h('button', {
                type: 'button',
                className: 'dsh-stabs__more',
                title: t('menu.next'),
                'aria-label': t('menu.next'),
                'data-pager': 'next',
              onClick: () => { goPage(1) },
              }, h(ChevronRightIcon))
              : null,
            showHistory
              ? h('button', {
                ref: refs.history,
                type: 'button',
                className: 'dsh-stabs__history',
                title: t('menu.historyTitle', { n: config.historyDays }),
                'aria-label': t('menu.historyTitle', { n: config.historyDays }),
                'aria-haspopup': 'dialog',
                'aria-expanded': menuOpen === 'history' ? 'true' : 'false',
                onClick: () => { setMenuOpen((value) => (value === 'history' ? null : 'history')) },
              }, h(ChevronDownIcon))
              : null)),
          menuOpen && box !== null
            ? h('div', {
              className: 'dsh-stabs__menu',
              ref: menuRef,
              'data-anchor': box.left === undefined ? 'right' : 'left',
              style: {
                top: `${box.top}px`,
                ...(box.left === undefined ? {} : { left: `${box.left}px` }),
                ...(box.right === undefined ? {} : { right: `${box.right}px` }),
                // 面板宽度与夹取用同一套数字，避免「按 330 夹、实际更窄」时留空隙。
                maxWidth: `${Math.min(330, Math.max(210, (typeof window === 'undefined' ? 1280 : window.innerWidth || 1280) - 24))}px`,
              },
              role: 'dialog',
              'aria-label': t('menu.panel'),
              tabIndex: -1,
            }, menuNodes)
            : null))
      }

      TabsBar.displayName = `SessionTabsBar(${variant})`
      return TabsBar
    }
