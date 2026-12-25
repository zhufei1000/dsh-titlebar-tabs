/**
 * dsh-titlebar-tabs 的渲染夹具
 *
 * 目的：用**真的 React** 跑**真的 client.js**，在没有 DSH 登录态的情况下把标签条画出来，
 * 好看清标题、图标、截断、`>` / `∨` 面板、悬停提示与设置区块。它替身的是 DSH 的
 * 「服务 + 插槽注册」，不是我的组件——组件、样式、模型都是插件里的那一份。
 *
 * 用法：index.html?scene=bar|menu|history|empty|attention|header|dark|interact
 *   bar        2 个进行中 + 1 个等待选择 + 2 个已完成未读 + 2 个已完成已读（顶栏 6 条，其余进 >）
 *   menu       同上，并在渲染后点开 `>` 面板
 *   history    同上，但 `doneLimit` 收紧，于是旧会话落进 `∨` 的「过去的会话」并点开它
 *   empty      没有任何会话（组件应当完全不渲染）
 *   attention  打开「等待选择优先」设置
 *   header     去掉 data-windows-titlebar，看 Web 端的会话顶栏变体
 *   dark       深色主题下再画一遍
 *   interact   真事件序列：点标签 / 点关闭 / 开 > / 开 ∨ / 恢复，结果写进 DOM
 *
 * 额外参数：?visible=9&done=20&days=5&caption=status&attention=1
 */

const params = new URLSearchParams(location.search)
const scene = params.get('scene') ?? 'bar'

if (scene === 'header') document.documentElement.removeAttribute('data-windows-titlebar')
if (scene === 'dark') document.documentElement.dataset.theme = 'dark'
// `?still=1`：把动效停在起始帧，方便截图看清图标本身（跑起来的效果另拍一张）。
if (params.get('still') === '1') {
  const still = document.createElement('style')
  still.textContent = '*,*::before,*::after{animation-play-state:paused !important;transition:none !important}'
  document.head.append(still)
}

/** 最小可订阅仓库，形状与 DSH 的 `ObservableSnapshot` 一致。 */
function createStore(initial) {
  let value = initial
  const listeners = new Set()
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set: (next) => {
      value = next
      for (const listener of [...listeners]) listener()
    },
  }
}

const NOW = new Date(2026, 11, 14, 20, 0, 0).getTime()
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WORKSPACE = '默认工作区'

/**
 * 造一行会话。
 * @param {string} id id。
 * @param {string} title 标题。
 * @param {object} [patch] 覆盖字段。
 * @returns {object} 会话行。
 */
function session(id, title, patch = {}) {
  return {
    id,
    displayTitle: title,
    title,
    running: false,
    blank: false,
    retainedBy: {},
    cwd: 'C:\\Users\\23599\\Documents\\deepseek-harness\\default-workspace',
    updatedAt: NOW,
    ...patch,
  }
}

/** 顶栏与历史共用的会话集合。 */
const ROWS = [
  // 最近开始跑的排最前；它同时充当「当前主视图会话」，用来验证高亮，以及「看着它完成不点绿」。
  session('s-running-new', '给插件补 17 个纯逻辑断言', {
    running: true,
    updatedAt: NOW - 5 * MINUTE,
    retainedBy: { mainView: 1 },
  }),
  session('s-running-old', '重构会话标签条的行模型', {
    running: true,
    updatedAt: NOW - 15 * MINUTE,
  }),
  session('s-answer', '把 ∨ 面板的分组改成按日历日', { running: true, updatedAt: NOW - 2 * MINUTE }),
  session('s-failed', '依赖装不上：ERESOLVE peer 冲突', { updatedAt: NOW - 8 * MINUTE }),
  session('s-unread-1', '看懂 dsh-session-status-hub 的 chrome 变体', { updatedAt: NOW - 30 * MINUTE }),
  session('s-unread-2', '确认 titlebar 高度是 40px', { updatedAt: NOW - 3 * HOUR }),
  session('s-read-1', '读 StateDot 的转圈配方', { updatedAt: NOW - 6 * HOUR }),
  session('s-read-2', '量一下菜单宽度，别和标签撞上', { updatedAt: NOW - 25 * HOUR }),
  session('s-hist-1', '把「已完成未读」和「已读」分开', { updatedAt: NOW - 26 * HOUR }),
  session('s-hist-2', 'macOS 上的 traffic lights 怎么让位', { updatedAt: NOW - 53 * HOUR }),
  session('s-old', '上个月的旧对话', { updatedAt: NOW - 20 * DAY }),
]

// 只有已读会话的场景：验证没有进行中 / 未读等优先标签时，置顶分组的分割线图标仍然显示。
if (scene === 'pin-only') {
  ROWS.splice(0, ROWS.length,
    session('s-read-1', '读 StateDot 的转圈配方', { updatedAt: NOW - 6 * HOUR }),
    session('s-read-2', '量一下菜单宽度，别和标签撞上', { updatedAt: NOW - 25 * HOUR }),
  )
}

// 走马灯场景：最近开始的「超长标题」是当前会话；再加一个「短标题」进行中会话，用来验证切换选中后动画即刻停掉。
if (scene === 'marquee' || scene === 'marquee-interact') {
  for (const row of ROWS) {
    if (row.id === 's-running-new') row.retainedBy = {}
  }
  ROWS.unshift(
    session('s-long-active', '排查会话标签过长时省略号后面还有哪些内容看不到以及怎样让选中的标签滚动展示完整标题', {
      running: true,
      updatedAt: NOW - 1 * MINUTE,
      retainedBy: { mainView: 1 },
    }),
    session('s-short-running', '短标题', { running: true, updatedAt: NOW - 2 * MINUTE }),
  )
}

const PENDING = new Map([['s-answer', { kind: 'approval', key: 'k1', sessionId: 's-answer' }]])
const UNREAD = new Set(['s-unread-1', 's-unread-2'])
const FAILED = new Set(['s-failed'])

const byId = {}
// 真机上 `sessions.list` 不传 ids 时，行上**没有** `running`：在跑与否只能从 sessionStatus 读。
// 夹具照这个形态铺，专门盯住「蓝色没实装」那个坑。
for (const row of ROWS) {
  const { running: _running, ...rest } = row
  byId[row.id] = rest
}

const statusMap = new Map()
for (const row of ROWS) {
  statusMap.set(row.id, {
    running: row.running,
    completionUnread: UNREAD.has(row.id),
    completionFailed: FAILED.has(row.id),
  })
}

// `?late=1`：故意让会话列表**晚一点**才到（启动瞬间为空）——复现「重启后先空快照、随后才有数据」的时序，
// 用来盯住「提前 return 之后又调用了 Hook」那类只在冷启动才炸的问题。
const LATE = params.get('late') === '1'
const sessions = {
  list: createStore(LATE ? { ids: [], byId: {}, phase: 'ready' } : { ids: ROWS.map((row) => row.id), byId, phase: 'ready' }),
}
const uiSession = {
  pendingInteractions: createStore(PENDING),
  sessionStatus: createStore(statusMap),
}
const opened = []
const uiWorkspace = {
  openSession: (id) => { opened.push(id) },
  workspaces: {
    list: createStore({
      items: [{
        workspaceId: 'w-default',
        path: 'C:\\Users\\23599\\Documents\\deepseek-harness\\default-workspace',
        title: WORKSPACE,
        sessionIds: ROWS.map((row) => row.id),
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-12-14T12:00:00.000Z',
      }],
      archivedSessionIds: [],
      pinnedSessionIds: [],
      state: 'idle',
      phase: 'ready',
      error: null,
    }),
  },
}
const locale = { getSnapshot: () => ({ active: 'zh-CN', locales: [], revision: 0 }), subscribe: () => () => {} }

const registrations = {}
let configValue = {}

// 夹具里允许用查询参数顶掉配置，方便压测宽窄与不同选项。
// 注意用 has() 判断：`Number(null)` 是 0，缺参会把 doneLimit 顶成 0。
const numberParam = (name) => (params.has(name) ? Number(params.get(name)) : Number.NaN)
if (Number.isFinite(numberParam('visible'))) configValue.visibleTabs = numberParam('visible')
if (Number.isFinite(numberParam('done'))) configValue.doneLimit = numberParam('done')
if (Number.isFinite(numberParam('days'))) configValue.historyDays = numberParam('days')
if (params.get('caption') !== null) configValue.caption = params.get('caption')
if (params.get('attention') === '1') configValue.attentionFirst = true
if (params.get('captionColor') !== null) configValue.captionColor = params.get('captionColor')
if (params.get('activeColor') !== null) configValue.activeColor = params.get('activeColor')
if (params.has('fontSize')) configValue.fontSize = Number(params.get('fontSize'))
// `history` 场景故意收紧已完成收录，让旧会话离开顶栏、落进 ∨。
if (scene === 'history') {
  configValue.doneLimit = 2
  configValue.visibleTabs = 5
}
// 分页场景要让已完成且已读的分组进入首屏，才能验证分割线和左右翻页。
// 优先级会话固定显示；这个数字只决定已读组每页的槽位。
if (scene === 'pager' || scene === 'pager-next') configValue.visibleTabs = 7

const ctx = {
  logger: { info() {}, warn() {}, error() {} },
  get: (name) => ({ sessions, uiSession, uiWorkspace, workspaces: uiWorkspace, locale })[name],
  effect: (fn) => {
    const dispose = fn()
    return () => { if (typeof dispose === 'function') dispose() }
  },
  slots: {
    inject: (_key, callback) => {
      const dispose = callback()
      return () => { if (typeof dispose === 'function') dispose() }
    },
    register: (definition, Component) => {
      const id = definition.key === undefined ? definition.name : `${definition.name}#${definition.key}`
      registrations[id] = Component
      return () => {}
    },
  },
}

if (Object.keys(configValue).length > 0) {
  window.localStorage.setItem('dsh-titlebar-tabs:config', JSON.stringify(configValue))
}
// 旧版本曾把「已关闭」落盘；这个场景故意留一条陈旧记录，验证新版本重启后不再读它。
if (scene === 'closed-restart') {
  window.localStorage.setItem('dsh-titlebar-tabs:closed', JSON.stringify({ 's-running-old': Date.now() - 5 * MINUTE }))
}

// ── 假侧栏：按官方约定铺 `data-row-key` 行，并记录每次 scrollIntoView ────────────
/** 每次 scrollIntoView 的记录：`{ rowKey, block }`。 */
const scrollLog = []

/**
 * 把行滚进视野这件事本身是浏览器的；夹具里只记录「谁被要求滚、用什么对齐」。
 * @returns {void}
 */
function installFakeSidebar() {
  const host = document.getElementById('fake-sidebar')
  const inner = document.getElementById('fake-sidebar-inner')
  if (host === null || inner === null) return
  // 只有交互场景需要把假侧栏摆出来；其它场景保持干净，免得挡住画面。
  if (scene === 'interact') host.style.display = 'block'

  const group = document.createElement('div')
  group.dataset.rowKey = 'workspace:w-default'
  group.style.cssText = 'padding:4px 6px;margin-bottom:4px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);font-size:12px'
  group.textContent = WORKSPACE
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.setAttribute('aria-expanded', 'true')
  toggle.textContent = '▾'
  toggle.style.cssText = 'margin-left:6px;border:0;background:transparent;cursor:pointer;color:inherit'
  group.append(toggle)
  inner.append(group)

  /** 被折叠时移除的行，展开时放回来（模拟官方「展开分组才渲染会话行」）。 */
  const pending = new Map()
  toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') === 'true'
    toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true')
    toggle.textContent = expanded ? '▸' : '▾'
    if (expanded) return
    for (const [id, node] of pending) {
      inner.append(node)
      pending.delete(id)
    }
  })

  for (const row of ROWS) {
    const node = document.createElement('div')
    node.dataset.rowKey = `session:${row.id}`
    node.textContent = row.displayTitle
    node.style.cssText = 'padding:3px 8px;border-radius:6px;font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
    inner.append(node)
  }

  /** 夹具动作：把某行藏起来并让分组显示为折叠，用于验证「先展开再定位」。 */
  window.harnessFakeSidebar = {
    collapse(id) {
      const node = inner.querySelector(`[data-row-key="session:${id}"]`)
      if (node === null) return false
      node.remove()
      pending.set(id, node)
      toggle.setAttribute('aria-expanded', 'false')
      toggle.textContent = '▸'
      return true
    },
    scrollLog,
  }

  // 记录滚动请求：真浏览器里 scrollIntoView 会移动容器，夹具只关心参数。
  Element.prototype.scrollIntoView = function scrollIntoView(options) {
    scrollLog.push({
      rowKey: this.dataset?.rowKey ?? null,
      block: typeof options === 'object' && options !== null ? options.block ?? null : null,
    })
  }
}

let plugin = null
/** 记录客户端半 require 过的模块名：排查「原生图标那条分支到底走没走」。 */
const requireLog = []
window.__ModuleLoader__ = {
  load: (definition) => {
    plugin = definition.factory((name) => {
      requireLog.push(name)
      if (name === 'react') return window.React
      // 夹具默认假装 DSH 的图标原子可用（真机上它一定在），`?native=0` 时才测回落分支。
      // 桩件的 `StateDot` 画虚线环、`FishLogo` 画一个占位鱼形，方便一眼看出走的是哪条路。
      if (name === '@deepseek-ai/dsh-client-ui-primitives' && params.get('native') !== '0') {
        return {
          StateDot: (props) => window.React.createElement('span', {
            className: 'harness-native-dot',
            'data-state': props.state,
            style: {
              display: 'inline-block',
              flex: 'none',
              width: `${props.size ?? 12}px`,
              height: `${props.size ?? 12}px`,
              border: '1.5px dashed #8ea0bd',
              borderRadius: '50%',
            },
          }),
          FishLogo: (props) => {
            const size = props.size ?? 24
            return window.React.createElement('svg', {
              width: size,
              height: (size * 17.04) / 23.16,
              viewBox: '0 0 23.16 17.04',
              fill: 'none',
              'aria-hidden': 'true',
            },
            window.React.createElement('path', {
              d: 'M2.2 8.6c3.4-4.2 9-5.6 13.6-3.2 1.6.8 3 2.1 4.1 3.7-1.1 1.6-2.5 2.9-4.1 3.7-4.6 2.4-10.2 1-13.6-3.2z',
              fill: 'currentColor',
            }),
            window.React.createElement('path', {
              d: 'M19.4 9.3l3.3 3.1-.7-3.1.7-3.1-3.3 3.1z',
              fill: 'currentColor',
            }))
          },
        }
      }
      throw new Error(`夹具里没有 ${name}`)
    })
  },
}

/**
 * 加载插件客户端半并激活。
 * @returns {Promise<void>} 激活完成。
 */
async function boot() {
  installFakeSidebar()
  await new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `../../client.js?harness=${Date.now()}`
    script.onload = resolve
    script.onerror = () => reject(new Error('client.js 加载失败'))
    document.body.append(script)
  })
  plugin.apply(ctx)

  const h = window.React.createElement
  const overlay = registrations['shell.overlay']
  const header = registrations['conversation.header.leading']
  const settings = registrations['plugins.bundle.config#dsh-titlebar-tabs']
  if (typeof overlay !== 'function') throw new Error('shell.overlay 没有注册')
  if (typeof header !== 'function') throw new Error('conversation.header.leading 没有注册')
  if (typeof settings !== 'function') throw new Error('plugins.bundle.config 没有注册')

  window.ReactDOM.createRoot(document.getElementById('overlay-host')).render(h(overlay))
  window.ReactDOM.createRoot(document.getElementById('header-host')).render(h(header))
  window.ReactDOM.createRoot(document.getElementById('config-host')).render(h(settings))

  const tick = (ms = 120) => new Promise((resolve) => { window.setTimeout(resolve, ms) })
  const waitFor = async (selector, timeout = 3000) => {
    const started = Date.now()
    while (Date.now() - started < timeout) {
      if (document.querySelector(selector) !== null) return true
      await tick(30)
    }
    return false
  }
  const click = (nodeOrSelector) => {
    const node = typeof nodeOrSelector === 'string' ? document.querySelector(nodeOrSelector) : nodeOrSelector
    node?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    return node !== null && node !== undefined
  }

  window.harness = {
    opened,
    registrations: Object.keys(registrations),
    tick,
    waitFor,
    click,
    snapshot: () => window.__DSH_SESSION_TABS__?.snapshot(),
    history: () => window.__DSH_SESSION_TABS__?.history(),
    setUnread: (ids) => {
      const next = new Map()
      for (const row of ROWS) {
        next.set(row.id, {
          running: row.running,
          completionUnread: ids.includes(row.id),
          completionFailed: FAILED.has(row.id),
        })
      }
      uiSession.sessionStatus.set(next)
    },
    /** `>` 是下一页：窗口移动一格，不是展开全部。 */
    pageNext: () => click('.dsh-stabs--chrome .dsh-stabs__more'),
    /** `<` 是上一页：窗口往回移动一格。 */
    pagePrev: () => click('.dsh-stabs--chrome .dsh-stabs__prev'),
    /** 幂等：面板已经开着就别再点（否则会把它关掉）。 */
    openHistory: () => {
      if (document.querySelector('.dsh-stabs__menu') === null) click('.dsh-stabs--chrome .dsh-stabs__history')
    },
    closeTab: (id) => window.__DSH_SESSION_TABS__?.closeTab(id),
    restoreTab: (id) => window.__DSH_SESSION_TABS__?.restoreTab(id),
    /** 切换当前主视图会话（走马灯场景用来验证：只有选中的标签才滚）。 */
    selectSession: (id) => {
      for (const row of Object.values(byId)) row.retainedBy = {}
      if (byId[id]) byId[id].retainedBy = { mainView: 1 }
      sessions.list.set({ ids: ROWS.map((row) => row.id), byId: { ...byId }, phase: 'ready' })
    },
    /** 改假侧栏列宽（模拟拖宽 / 收起 / 抽屉）。 */
    setSidebarWidth: (px) => {
      const frame = document.getElementById('app-frame')
      if (frame !== null) frame.style.gridTemplateColumns = `${px}px minmax(0, 1fr) 0px`
    },
    /** 读对齐几何：侧栏边界 x、标题右缘、首个标签左缘。 */
    alignInfo: () => {
      const bar = document.querySelector('.dsh-stabs--chrome')
      const frame = document.getElementById('app-frame')
      const track = parseFloat(String(getComputedStyle(frame).gridTemplateColumns || '').split(' ')[0])
      const cap = bar?.querySelector('.dsh-stabs__caption')?.getBoundingClientRect() ?? null
      const tab = bar?.querySelector('.dsh-stabs__tab')?.getBoundingClientRect() ?? null
      return {
        align: bar?.dataset.align ?? null,
        edge: Number.isFinite(track) ? Math.round(frame.getBoundingClientRect().left + track) : null,
        captionRight: cap === null ? null : Math.round(cap.right),
        firstTabLeft: tab === null ? null : Math.round(tab.left),
      }
    },
  }

  if (scene === 'marquee' || scene === 'marquee-interact') {
    await window.harnessMarqueeScene({ scene, waitFor, tick, harness: window.harness })
  }

  if (scene === 'closed-restart') {
    const result = { scene, steps: [] }
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      await tick(240)
      result.storedBefore = window.localStorage.getItem('dsh-titlebar-tabs:closed')
      result.closed = window.__DSH_SESSION_TABS__?.closed() ?? null
      result.tabs = [...document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab')]
        .map((node) => node.getAttribute('title'))
      window.harness.openHistory()
      await tick(200)
      result.menuTitles = [...document.querySelectorAll('.dsh-stabs__menuTitle')].map((node) => node.textContent)
      result.groups = [...document.querySelectorAll('.dsh-stabs__menuGroup')].map((node) => node.textContent)
      result.restore = document.querySelector('.dsh-stabs__menuRestore') !== null
      result.ok = true
    } catch (error) {
      result.ok = false
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'script-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'menu') {
    await waitFor('.dsh-stabs--chrome .dsh-stabs__more')
    window.harness.openHistory()
  }
  if (scene === 'history') {
    await waitFor('.dsh-stabs--chrome .dsh-stabs__history')
    window.harness.openHistory()
  }

  /** React 受控控件在夹具里改值：走原生 setter 再派发事件，React 才认。 */
  const setNativeValue = (node, value) => {
    const proto = node instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(node, value)
    if (node instanceof HTMLSelectElement) {
      node.dispatchEvent(new Event('change', { bubbles: true }))
    } else {
      node.dispatchEvent(new Event('input', { bubbles: true }))
      node.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }
  const cssOf = (selector, prop) => {
    const node = document.querySelector(selector)
    return node === null ? null : getComputedStyle(node)[prop]
  }

  if (scene === 'appearance') {
    // 默认 / 自定义外观的 computed style 采集（验证颜色、字号、外框色是否真的生效）。
    await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
    await tick(220)
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const npmValue = document.querySelector('.dsh-stabs-cfg__badge--npm .dsh-stabs-cfg__badgeSide--value')?.textContent
      const starsValue = document.querySelector('.dsh-stabs-cfg__badge--stars .dsh-stabs-cfg__badgeSide--value')?.textContent
      if (npmValue && npmValue !== '…' && starsValue && starsValue !== '…') break
      await tick(100)
    }
    const active = document.querySelector('.dsh-stabs--chrome .dsh-stabs__tab[data-active="true"]')
    const activeStyle = active === null ? null : getComputedStyle(active)
    const readFont = (node) => {
      if (node === null || node === undefined) return null
      const style = getComputedStyle(node)
      return {
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        fontWeight: style.fontWeight,
        fontFamily: style.fontFamily,
      }
    }
    const result = {
      scene,
      config: window.__DSH_SESSION_TABS__?.config(),
      hostFontSize: getComputedStyle(document.body).fontSize,
      appFontSize: getComputedStyle(document.body).getPropertyValue('--dsh-content-font-size').trim(),
      about: {
        title: document.querySelector('.dsh-stabs-cfg__aboutTitle')?.textContent ?? null,
        hint: document.querySelector('.dsh-stabs-cfg__aboutHint')?.textContent ?? null,
        hintHref: document.querySelector('.dsh-stabs-cfg__aboutHint')?.getAttribute('href') ?? null,
        links: [...document.querySelectorAll('.dsh-stabs-cfg__link')].map((node) => ({
          label: node.querySelector('.dsh-stabs-cfg__linkLabel')?.textContent ?? null,
          value: node.querySelector('.dsh-stabs-cfg__linkValue')?.textContent ?? null,
          href: node.getAttribute('href'),
          target: node.getAttribute('target'),
          rel: node.getAttribute('rel'),
        })),
      },
      badges: [...document.querySelectorAll('.dsh-stabs-cfg__badge')].map((node) => ({
        kind: [...node.classList].find((name) => name.startsWith('dsh-stabs-cfg__badge--'))?.replace('dsh-stabs-cfg__badge--', '') ?? null,
        label: node.querySelector('.dsh-stabs-cfg__badgeSide:not(.dsh-stabs-cfg__badgeSide--value)')?.textContent?.trim() ?? null,
        value: node.querySelector('.dsh-stabs-cfg__badgeSide--value')?.textContent?.trim() ?? null,
        href: node.getAttribute('href'),
        target: node.getAttribute('target'),
        rel: node.getAttribute('rel'),
        icon: node.querySelector('.dsh-stabs-cfg__badgeIcon svg') !== null,
      })),
      caption: {
        color: cssOf('.dsh-stabs--chrome .dsh-stabs__captionText', 'color'),
        fontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__captionText', 'fontSize'),
        divider: getComputedStyle(document.querySelector('.dsh-stabs--chrome .dsh-stabs__caption'), '::after').backgroundColor,
      },
      tab: {
        fontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__tab', 'fontSize'),
        height: cssOf('.dsh-stabs--chrome .dsh-stabs__tab', 'height'),
        moreFontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__more', 'fontSize'),
        historyFontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__history', 'fontSize'),
        activeBorderColor: activeStyle?.borderTopColor ?? null,
        activeBoxShadow: activeStyle?.boxShadow ?? null,
      },
      labelFont: readFont(document.querySelector('.dsh-stabs--chrome .dsh-stabs__label')),
      answerIcon: (() => {
        const node = document.querySelector('.dsh-stabs--chrome .dsh-stabs__fish--answer')
        if (node === null) return null
        return {
          found: true,
          color: getComputedStyle(node).color,
          hasSvg: node.querySelector('svg') !== null,
          dotInstead: document.querySelector('.dsh-stabs--chrome .dsh-stabs__tab[data-state="answer"] .dsh-stabs__dot') !== null,
        }
      })(),
      sidebarSampleFont: readFont(document.getElementById('sidebar-session-sample')),
      settings: {
        colors: [...document.querySelectorAll('.dsh-stabs-cfg__color')].map((node) => ({
          key: node.getAttribute('data-config-key'),
          value: node.value,
          resetDisabled: document.querySelector(`.dsh-stabs-cfg__reset[data-reset-key="${node.getAttribute('data-config-key')}"]`)?.disabled ?? null,
        })),
        fontSize: document.querySelector('.dsh-stabs-cfg__select[data-config-key="fontSize"]')?.value ?? null,
      },
      errors: window.__DSH_SESSION_TABS__?.errors?.() ?? [],
    }
    const pre = document.createElement('pre')
    pre.id = 'script-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'appearance-interact') {
    // 真事件序列：在设置面板里改标题颜色 / 字号 / 外框颜色 / 恢复默认，读回 computed style 与落盘值。
    // 关掉 CSS 过渡，避免 headless 的虚拟时间不推进动画时读到过渡起始色。
    const noTransition = document.createElement('style')
    noTransition.textContent = '*,*::before,*::after{transition:none !important}'
    document.head.append(noTransition)
    const result = { steps: [] }
    const read = (step) => {
      const active = document.querySelector('.dsh-stabs--chrome .dsh-stabs__tab[data-active="true"]')
      result.steps.push({
        step,
        config: window.__DSH_SESSION_TABS__?.config(),
        captionColor: cssOf('.dsh-stabs--chrome .dsh-stabs__captionText', 'color'),
        captionFontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__captionText', 'fontSize'),
        tabFontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__tab', 'fontSize'),
        moreFontSize: cssOf('.dsh-stabs--chrome .dsh-stabs__more', 'fontSize'),
        activeBorderColor: active === null ? null : getComputedStyle(active).borderTopColor,
        stored: window.localStorage.getItem('dsh-titlebar-tabs:config'),
      })
    }
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      await tick(220)
      read('defaults')
      // DSH 设置里的字号大小（--dsh-content-font-size）变了：标题跟着变，会话标签保持与侧栏一致。
      document.body.style.setProperty('--dsh-content-font-size', '20px')
      await tick(80)
      read('appFontSize20')
      document.body.style.setProperty('--dsh-content-font-size', '16px')
      await tick(80)
      setNativeValue(document.querySelector('.dsh-stabs-cfg__color[data-config-key="captionColor"]'), '#ff3366')
      await tick(140)
      read('captionColor')
      setNativeValue(document.querySelector('.dsh-stabs-cfg__select[data-config-key="fontSize"]'), '18')
      await tick(140)
      read('fontSize18')
      setNativeValue(document.querySelector('.dsh-stabs-cfg__color[data-config-key="activeColor"]'), '#00ccff')
      await tick(140)
      read('activeColor')
      click(document.querySelector('.dsh-stabs-cfg__reset[data-reset-key="captionColor"]'))
      await tick(140)
      read('captionReset')
      setNativeValue(document.querySelector('.dsh-stabs-cfg__select[data-config-key="fontSize"]'), '0')
      await tick(140)
      read('fontSizeFollow')
      result.ok = true
    } catch (error) {
      result.ok = false
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'script-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'interact') {
    const result = { steps: [] }
    const titles = () => [...document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab')]
      .map((node) => node.getAttribute('title'))
    const record = (name, extra) => { result.steps.push({ step: name, ...extra }) }
    try {
      result.rendered = await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      // 侧栏边界是挂载后量出来的（16ms 合并），先让出两拍再记录初始状态。
      await tick(160)
      record('initial', {
        requireLog: [...requireLog],
        runningIcon: (() => {
          const node = document.querySelector('.dsh-stabs--chrome .dsh-stabs__tailWag')
          if (node === null) return null
          const style = window.getComputedStyle(node)
          return {
            kind: 'tailWag',
            animationName: style.animationName,
            duration: style.animationDuration,
            timing: style.animationTimingFunction,
            direction: style.animationDirection,
            color: style.color,
            lineAnimation: (() => {
              const tab = document.querySelector('.dsh-stabs--chrome .dsh-stabs__tab[data-state="running"]')
              return tab === null ? null : getComputedStyle(tab, '::after').animationName
            })(),
          }
        })(),
        tabs: titles(),
        caption: document.querySelector('.dsh-stabs--chrome .dsh-stabs__caption')?.textContent,
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
        history: document.querySelector('.dsh-stabs--chrome .dsh-stabs__history') !== null,
        snapshot: window.__DSH_SESSION_TABS__?.snapshot(),
      })

      // 左侧栏对齐：默认 380px → 首个标签左缘与标题右缘都落在侧栏边界上。
      record('alignDefault', window.harness.alignInfo())
      window.harness.setSidebarWidth(280)
      await tick(400)
      record('alignNarrow', window.harness.alignInfo())
      window.harness.setSidebarWidth(344)
      await tick(400)
      record('alignBorder', window.harness.alignInfo())
      window.harness.setSidebarWidth(420)
      await tick(400)
      record('alignWide', window.harness.alignInfo())
      window.harness.setSidebarWidth(0)
      await tick(400)
      record('alignDrawer', window.harness.alignInfo())
      window.harness.setSidebarWidth(380)
      await tick(400)
      record('alignRestored', window.harness.alignInfo())

      click(document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab')[1])
      // 揭示是「下一帧」做的，先让出一帧再读日志。
      await tick(220)
      record('openSecond', {
        opened: [...opened],
        // 点标签后侧栏应当被要求「把这一行滚到中间」。
        scrolledTo: window.harnessFakeSidebar?.scrollLog.at(-1) ?? null,
        config: window.__DSH_SESSION_TABS__?.config(),
        sidebarRows: document.querySelectorAll('[data-row-key]').length,
        revealLog: window.__DSH_SESSION_TABS__?.revealLog?.() ?? null,
      })

      // 会话行不在 DOM（分组折叠）→ 先展开分组，再滚到会话行。
      window.harnessFakeSidebar?.collapse('s-old')
      window.__DSH_SESSION_TABS__?.openSession('s-old')
      await tick(600)
      record('revealAfterExpand', {
        log: [...(window.harnessFakeSidebar?.scrollLog ?? [])].slice(-3),
        revealLog: window.__DSH_SESSION_TABS__?.revealLog?.() ?? null,
        groupExpanded: document.querySelector('[data-row-key="workspace:w-default"] [aria-expanded]')?.getAttribute('aria-expanded'),
      })

      // `<` / `>` = 分页滑条：点一下窗口移动一格，不是展开全部。
      const beforePage = titles()
      window.harness.pageNext()
      await tick(500)
      record('pagedNext', {
        before: beforePage,
        after: titles(),
        prev: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev') !== null,
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
      })
      window.harness.pagePrev()
      await tick(300)
      record('pagedBack', {
        tabs: titles(),
        prev: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev') !== null,
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
      })

      click('.dsh-stabs--chrome .dsh-stabs__tab .dsh-stabs__close')
      await tick()
      record('afterClose', {
        tabs: titles(),
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
        closed: window.__DSH_SESSION_TABS__?.closed(),
        closedStored: window.localStorage.getItem('dsh-titlebar-tabs:closed'),
      })

      window.harness.openHistory()
      await tick()
      record('historyOpen', {
        menuTitles: [...document.querySelectorAll('.dsh-stabs__menuTitle')].map((node) => node.textContent),
        groups: [...document.querySelectorAll('.dsh-stabs__menuGroup')].map((node) => node.textContent),
        rows: [...document.querySelectorAll('.dsh-stabs__menuRow .dsh-stabs__menuLabel')].map((node) => node.textContent),
        workspaces: [...document.querySelectorAll('.dsh-stabs__menuRow .dsh-stabs__menuWorkspace')].map((node) => node.textContent),
        restore: document.querySelector('.dsh-stabs__menuRestore') !== null,
      })

      // 面板开着时点外面 → 应当收起来（这是「点其他地方也能收拢」）。
      document.querySelector('.card')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await tick(120)
      record('dismissOnOutside', { menuOpen: document.querySelector('.dsh-stabs__menu') !== null })
      window.harness.openHistory()
      await tick()

      // 点历史里的第一条 → 跳过去。
      const historyRow = [...document.querySelectorAll('button.dsh-stabs__menuRow')]
        .find((node) => node.querySelector('.dsh-stabs__menuLabel') !== null)
      click(historyRow)
      await tick()
      record('openHistoryRow', { opened: [...opened] })

      window.harness.openHistory()
      await tick()
      click('.dsh-stabs__menuRestore')
      await tick()
      record('afterRestore', {
        tabs: titles(),
        closed: window.__DSH_SESSION_TABS__?.closed(),
        tooltip: document.querySelector('.dsh-stabs--chrome .dsh-stabs__tab')?.getAttribute('title'),
      })
      result.ok = true
    } catch (error) {
      result.ok = false
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'script-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    // 同时回传给夹具服务器：`--dump-dom` 并非在所有 Edge 版本上都输出内容。
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略：截图与 DOM 里的 <pre> 仍然在 */
    }
  }

  if (scene === 'keyboard') {
    const result = { scene: 'keyboard', steps: [], ok: false }
    const record = (step, extra) => { result.steps.push({ step, ...extra }) }
    const key = (node, value) => node.dispatchEvent(new KeyboardEvent('keydown', {
      key: value,
      bubbles: true,
      cancelable: true,
    }))
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tabMain')
      await tick(260)
      const first = document.querySelector('.dsh-stabs--chrome .dsh-stabs__tabMain')
      first.focus()
      record('initial', {
        label: document.activeElement?.getAttribute('aria-label'),
        closeTabIndex: first.parentElement?.querySelector('.dsh-stabs__close')?.getAttribute('tabindex'),
      })

      key(first, 'ArrowRight')
      await tick(100)
      const second = document.activeElement
      record('arrowRight', {
        label: second?.getAttribute('aria-label'),
        closeTabIndex: second?.parentElement?.querySelector('.dsh-stabs__close')?.getAttribute('tabindex'),
      })

      key(second, 'Delete')
      await tick(260)
      const afterDelete = document.activeElement
      record('delete', {
        activeClass: afterDelete?.className,
        activeLabel: afterDelete?.getAttribute('aria-label'),
      })

      document.querySelector('.dsh-stabs--chrome .dsh-stabs__history')?.click()
      await tick(220)
      record('menuOpen', {
        open: document.querySelector('.dsh-stabs__menu') !== null,
        role: document.querySelector('.dsh-stabs__menu')?.getAttribute('role'),
        activeClass: document.activeElement?.className,
        activeLabel: document.activeElement?.getAttribute('aria-label'),
      })

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await tick(180)
      record('escape', {
        open: document.querySelector('.dsh-stabs__menu') !== null,
        activeClass: document.activeElement?.className,
        activeLabel: document.activeElement?.getAttribute('aria-label'),
      })
      result.ok = result.steps.every((step) => {
        if (step.step === 'arrowRight') return step.label !== null && step.closeTabIndex === '0'
        if (step.step === 'delete') return step.activeClass === 'dsh-stabs__tabMain'
        if (step.step === 'menuOpen') return step.open === true && step.role === 'dialog' && step.activeClass === 'dsh-stabs__menuRow'
        if (step.step === 'escape') return step.open === false && step.activeClass === 'dsh-stabs__history'
        return true
      })
    } catch (error) {
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'keyboard-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'layout') {
    const result = { scene: 'layout', steps: [], ok: false }
    const record = (step, extra) => { result.steps.push({ step, ...extra }) }
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      await tick(400)
      const initial = window.harness.alignInfo()
      initial.barLeft = Math.round(document.querySelector('.dsh-stabs--chrome')?.getBoundingClientRect?.().left ?? 0)
      record('initial', initial)

      window.harness.setSidebarWidth(400)
      await tick(500)
      const wider = window.harness.alignInfo()
      record('wider', wider)

      const menu = document.querySelector('[data-windows-menu]')
      const beforeMenuLeft = Math.round(menu?.getBoundingClientRect?.().left ?? 0)
      const clone = menu?.cloneNode?.(true) ?? null
      if (clone !== null) {
        clone.style.left = '72px'
        menu.replaceWith(clone)
      }
      await tick(1400)
      const barLeft = Math.round(document.querySelector('.dsh-stabs--chrome')?.getBoundingClientRect?.().left ?? 0)
      record('menuReplaced', { beforeMenuLeft, menuLeft: Math.round(clone?.getBoundingClientRect?.().left ?? 0), barLeft })

      const next = { caption: 'status', visibleTabs: 7 }
      localStorage.setItem('dsh-titlebar-tabs:config', JSON.stringify(next))
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'dsh-titlebar-tabs:config',
        newValue: JSON.stringify(next),
        storageArea: localStorage,
      }))
      await tick(400)
      record('storage', {
        caption: document.querySelector('.dsh-stabs--chrome .dsh-stabs__caption')?.textContent,
        tabs: document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab').length,
      })

      const menuStep = result.steps.find((step) => step.step === 'menuReplaced')
      const storageStep = result.steps.find((step) => step.step === 'storage')
      result.ok = wider.firstTabLeft > initial.firstTabLeft
        && menuStep !== undefined
        && menuStep.barLeft > initial.barLeft
        && storageStep?.caption === '会话状态'
        && storageStep?.tabs === 7
    } catch (error) {
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'layout-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'pager') {
    const result = { scene: 'pager', steps: [], ok: false }
    const record = (step, extra) => { result.steps.push({ step, ...extra }) }
    const titles = () => [...document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab')]
      .map((node) => node.getAttribute('title'))
    const widths = () => [...document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab')]
      .map((node) => Math.round(node.getBoundingClientRect().width * 100) / 100)
    const dividerCount = () => document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__divider').length
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      await tick(350)
      const all = window.harness.snapshot()?.rows ?? []
      const initialTitles = titles()
      record('initial', {
        titles: initialTitles,
        widths: widths(),
        divider: dividerCount(),
        prev: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev') !== null,
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
        prevLabel: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev')?.getAttribute('aria-label') ?? null,
        captionColor: (() => {
          const node = document.querySelector('.dsh-stabs--chrome .dsh-stabs__caption')
          return node === null ? null : getComputedStyle(node).color
        })(),
      })

      window.harness.pageNext()
      await tick(400)
      const nextTitles = titles()
      record('next', {
        titles: nextTitles,
        widths: widths(),
        divider: dividerCount(),
        prev: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev') !== null,
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
        prevLabel: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev')?.getAttribute('aria-label') ?? null,
        prevBesideDivider: (() => {
          const prev = document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev')
          return prev?.previousElementSibling?.classList.contains('dsh-stabs__divider') ?? false
        })(),
        dividerColor: (() => {
          const node = document.querySelector('.dsh-stabs--chrome .dsh-stabs__divider')
          return node === null ? null : getComputedStyle(node).backgroundColor
        })(),
        captionColor: (() => {
          const node = document.querySelector('.dsh-stabs--chrome .dsh-stabs__caption')
          return node === null ? null : getComputedStyle(node).color
        })(),
      })

      window.harness.pagePrev()
      await tick(400)
      record('back', {
        titles: titles(),
        widths: widths(),
        divider: dividerCount(),
        prev: document.querySelector('.dsh-stabs--chrome .dsh-stabs__prev') !== null,
        next: document.querySelector('.dsh-stabs--chrome .dsh-stabs__more') !== null,
      })

      const initial = result.steps.find((step) => step.step === 'initial')
      const next = result.steps.find((step) => step.step === 'next')
      const back = result.steps.find((step) => step.step === 'back')
      result.ok = initial !== undefined && next !== undefined && back !== undefined
        && initial.titles.length === 7
        && initial.divider === 1
        && initial.prev === false
        && initial.next === true
        && next.titles.length === 7
        && next.titles.slice(0, 6).join('\\n') === initial.titles.slice(0, 6).join('\\n')
        && next.widths.slice(0, 6).join(',') === initial.widths.slice(0, 6).join(',')
        && next.titles[next.titles.length - 1]?.startsWith(all[7]?.title ?? '')
        && next.divider === 1
        && next.prev === true
        && next.prevLabel !== null
        && next.next === true
        && back.titles.join('\\n') === initial.titles.join('\\n')
        && back.widths.slice(0, 6).join(',') === initial.widths.slice(0, 6).join(',')
        && back.prev === false
        && back.next === true
    } catch (error) {
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'pager-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'pager-next') {
    // 视觉检查用：停在“已经按过一次 >”的状态，不自动返回。
    await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
    await tick(300)
    window.harness.pageNext()
    await tick(700)
  }

  if (scene === 'pin') {
    const result = { scene, steps: [] }
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      await tick(240)
      const bar = () => document.querySelector('.dsh-stabs--chrome')
      const readTab = () => [...bar().querySelectorAll('.dsh-stabs__tab')]
        .find((node) => node.textContent.includes('读 StateDot'))
      const snapshot = () => ({
        order: [...bar().querySelectorAll('.dsh-stabs__tab')]
          .map((node) => (node.getAttribute('title') ?? '').split('\n')[0]),
        pinned: readTab()?.getAttribute('data-pinned') ?? null,
        mark: readTab()?.querySelector('.dsh-stabs__pinnedMark') !== null
          && readTab()?.querySelector('.dsh-stabs__pinnedMark') !== undefined,
        pinDividers: bar().querySelectorAll('.dsh-stabs__pinnedDivider').length,
        readDividers: bar().querySelectorAll('.dsh-stabs__divider').length,
        stored: window.localStorage.getItem('dsh-titlebar-tabs:pinned'),
      })
      result.steps.push({ step: 'initial', ...snapshot() })
      readTab().querySelector('.dsh-stabs__pinToggle').click()
      await tick(350)
      result.steps.push({ step: 'pinned', ...snapshot() })
      readTab().querySelector('.dsh-stabs__pinToggle').click()
      await tick(350)
      result.steps.push({ step: 'unpinned', ...snapshot() })
      const initial = result.steps.find((step) => step.step === 'initial')
      const pinned = result.steps.find((step) => step.step === 'pinned')
      const unpinned = result.steps.find((step) => step.step === 'unpinned')
      result.ok = initial !== undefined && pinned !== undefined && unpinned !== undefined
        && initial.pinned === null
        && pinned.pinned === '1'
        && pinned.mark === true
        && pinned.pinDividers === 1
        && pinned.readDividers === 1
        && pinned.stored === '["s-read-1"]'
        && pinned.order.indexOf('读 StateDot 的转圈配方') > pinned.order.indexOf('确认 titlebar 高度是 40px')
        && pinned.order.indexOf('读 StateDot 的转圈配方') < pinned.order.indexOf('量一下菜单宽度，别和标签撞上')
        && unpinned.pinned === null
        && unpinned.pinDividers === 0
        && unpinned.stored === '[]'
    } catch (error) {
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'pin-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'pin-only') {
    const result = { scene, steps: [] }
    try {
      await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
      await tick(240)
      const bar = () => document.querySelector('.dsh-stabs--chrome')
      const readTab = () => [...bar().querySelectorAll('.dsh-stabs__tab')]
        .find((node) => node.textContent.includes('读 StateDot'))
      const snapshot = () => ({
        pinDividers: bar().querySelectorAll('.dsh-stabs__pinnedDivider').length,
        pinned: readTab()?.getAttribute('data-pinned') ?? null,
        order: [...bar().querySelectorAll('.dsh-stabs__tab')]
          .map((node) => (node.getAttribute('title') ?? '').split('\n')[0]),
      })
      result.steps.push({ step: 'initial', ...snapshot() })
      readTab().querySelector('.dsh-stabs__pinToggle').click()
      await tick(350)
      result.steps.push({ step: 'pinned', ...snapshot() })
      const initial = result.steps.find((step) => step.step === 'initial')
      const pinned = result.steps.find((step) => step.step === 'pinned')
      result.ok = initial !== undefined && pinned !== undefined
        && initial.pinDividers === 0
        && pinned.pinDividers === 1
        && pinned.pinned === '1'
        && pinned.order[0] === '读 StateDot 的转圈配方'
    } catch (error) {
      result.error = String(error?.stack ?? error)
    }
    const pre = document.createElement('pre')
    pre.id = 'pin-only-result'
    pre.textContent = JSON.stringify(result, null, 2)
    document.body.append(pre)
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }

  if (scene === 'late') {
    // 冷启动时序：先渲染一帧空的（totalKnown === 0 → 提前 return），再把会话快照送到。
    await tick(300)
    const before = document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab').length
    sessions.list.set({ ids: ROWS.map((row) => row.id), byId, phase: 'ready' })
    const appeared = await waitFor('.dsh-stabs--chrome .dsh-stabs__tab', 2500)
    const result = {
      scene: 'late',
      tabsBeforeData: before,
      tabsAppeared: appeared,
      tabs: document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab').length,
      errors: window.__DSH_SESSION_TABS__?.errors?.() ?? null,
      renderErrors: [...document.querySelectorAll('#overlay-host [data-react-error], #overlay-host')].map((node) => node.textContent?.slice(0, 200) ?? ''),
    }
    try {
      await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
    } catch {
      /* 忽略 */
    }
  }
}

boot().catch((error) => {
  document.body.insertAdjacentHTML('beforeend',
    `<pre style="position:fixed;left:16px;bottom:16px;padding:10px;background:#7f1d1d;color:#fff;border-radius:8px;z-index:9999">夹具启动失败：${String(error?.stack ?? error)}</pre>`)
  throw error
})
