/**
 * dsh-titlebar-tabs —— 纯逻辑回归测试
 *
 * client.js 是 classic 脚本（不是模块），所以这里用 `node:vm` 造一个最小页面环境，
 * 让 `window.__ModuleLoader__.load()` 被调用一次，拿到工厂，再用一个假 React 物化出
 * 插件对象，然后直接测 `__model` 上的纯函数。
 *
 * 只测「排在最前 / 排序 / 未读已读 / 截断 / 关闭与恢复 / 过去的会话 / 工作区标题」
 * 这些真正会出错的地方；DOM 与 React 渲染由 tools/harness 里的渲染夹具覆盖。
 *
 * 运行：node test/model.test.mjs
 */

import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const SOURCE = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

/**
 * 在最小页面环境里物化插件，返回 `__model`。
 * @returns {object} 模型层纯函数集合。
 */
function loadModel() {
  let registered = null
  const fakeReact = {
    createElement: () => ({}),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useRef: () => ({ current: null }),
    useMemo: (factory) => factory(),
    createRef: () => ({ current: null }),
    useCallback: (fn) => fn,
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  }
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load: (definition) => { registered = definition },
      },
      localStorage: {
        values: new Map(),
        getItem(key) { return this.values.has(key) ? this.values.get(key) : null },
        setItem(key, value) { this.values.set(key, String(value)) },
      },
      addEventListener() {},
      removeEventListener() {},
      requestAnimationFrame: () => 0,
      cancelAnimationFrame() {},
      innerWidth: 1920,
    },
    document: {
      querySelector: () => null,
      addEventListener() {},
      removeEventListener() {},
    },
    navigator: { language: 'zh-CN' },
    console: { warn() {}, error() {}, info() {}, debug() {} },
  }
  sandbox.globalThis = sandbox
  vm.createContext(sandbox)
  vm.runInContext(SOURCE, sandbox)
  assert.notEqual(registered, null, 'client.js 应当通过 __ModuleLoader__.load 注册工厂')
  assert.equal(registered.id, 'dsh-titlebar-tabs', '注册 id 必须等于包名')
  const plugin = registered.factory((name) => {
    assert.equal(name, 'react', '客户端半只应当 require react')
    return fakeReact
  })
  assert.equal(typeof plugin.apply, 'function')
  // 跨 realm 的数组原型不同，比较字符串而不是结构。
  assert.equal(Array.from(plugin.inject).join(','), 'sessions,uiSession,slots')
  // 不可枚举：Cordis 不会看到 __model。
  assert.equal(Object.keys(plugin).includes('__model'), false)
  return plugin.__model
}

const model = loadModel()

/**
 * 结构比较：模型跑在 vm 的独立 realm 里，数组 / 对象原型与本文件不同，
 * `deepStrictEqual` 会因此误判，所以比 JSON 文本。
 * @param {unknown} actual 实际值。
 * @param {unknown} expected 期望值。
 * @param {string} [message] 断言信息。
 * @returns {void}
 */
function eq(actual, expected, message) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected), message)
}

const MINUTE = 60 * 1000
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const NOW = new Date(2026, 11, 14, 20, 0, 0).getTime()

/**
 * 造一个会话行。
 * @param {string} id id。
 * @param {object} [patch] 覆盖字段。
 * @returns {object} 会话行。
 */
function row(id, patch = {}) {
  return {
    id,
    displayTitle: `会话 ${id}`,
    running: false,
    blank: false,
    retainedBy: {},
    updatedAt: NOW,
    ...patch,
  }
}

/**
 * 造一份 `sessions.list` 快照。
 * @param {object[]} rows 会话行。
 * @returns {{byId: object}} 快照。
 */
function listOf(rows) {
  const byId = {}
  for (const item of rows) byId[item.id] = item
  return { byId }
}

/**
 * 造一份 `uiSession.sessionStatus` 快照。
 * @param {Record<string, boolean>} unread 会话 id → 是否未读。
 * @returns {Map<string, object>} 快照。
 */
function statusesOf(unread) {
  const map = new Map()
  for (const [id, completionUnread] of Object.entries(unread)) map.set(id, { completionUnread })
  return map
}

test('进行中的会话排在最前，越晚开始越靠前', () => {
  const list = listOf([
    row('late', { running: true, updatedAt: NOW - 1 * HOUR }),
    row('early', { running: true, updatedAt: NOW - 3 * HOUR }),
    row('done', { updatedAt: NOW }),
  ])
  const { rows } = model.deriveRows({ list, pending: new Map(), config: {} })
  eq(rows.map((item) => item.id), ['late', 'early', 'done'])
  // 没有状态服务、也没有本地记账时，完成态是「已读」。
  eq(rows.map((item) => item.state), ['running', 'running', 'read'])
})

test('待选择排在进行中之后、已完成之前，且带 pendingKind', () => {
  const list = listOf([
    row('run', { running: true, updatedAt: NOW - 3 * HOUR }),
    row('waiting', { running: true, updatedAt: NOW - 1 * HOUR }),
    row('done', { updatedAt: NOW }),
  ])
  const pending = new Map([['waiting', { kind: 'approval', key: 'k1', sessionId: 'waiting' }]])
  const { rows } = model.deriveRows({ list, pending, config: {} })
  eq(rows.map((item) => item.id), ['run', 'waiting', 'done'])
  assert.equal(rows[1].state, 'answer')
  assert.equal(rows[1].pendingKind, 'approval')
})

test('attentionFirst 把等待选择提到最前', () => {
  const list = listOf([
    row('run', { running: true, updatedAt: NOW - 3 * HOUR }),
    row('waiting', { running: true, updatedAt: NOW - 1 * HOUR }),
  ])
  const pending = new Map([['waiting', { kind: 'question' }]])
  const { rows } = model.deriveRows({ list, pending, config: { attentionFirst: true } })
  eq(rows.map((item) => item.id), ['waiting', 'run'])
})

test('已完成里：未读（绿圈）在前，已读（无图标）排后面', () => {
  const list = listOf([
    row('read-new', { updatedAt: NOW }),
    row('unread-old', { updatedAt: NOW - 5 * HOUR }),
    row('read-old', { updatedAt: NOW - 9 * HOUR }),
    row('unread-new', { updatedAt: NOW - 1 * HOUR }),
  ])
  const statuses = statusesOf({ 'read-new': false, 'unread-old': true, 'read-old': false, 'unread-new': true })
  const { rows } = model.deriveRows({ list, statuses, config: {} })
  eq(rows.map((item) => item.id), ['unread-new', 'unread-old', 'read-new', 'read-old'])
  eq(rows.map((item) => item.state), ['unread', 'unread', 'read', 'read'])
  assert.equal(model.groupOf('running'), 0)
  assert.equal(model.groupOf('answer'), 1)
  assert.equal(model.groupOf('failed'), 2)
  assert.equal(model.groupOf('unread'), 3)
  assert.equal(model.groupOf('read'), 4)
})

test('置顶：已读置顶排在未读之后、普通已读之前；状态优先且不被 doneLimit 截断', () => {
  const list = listOf([
    row('run', { running: true, updatedAt: NOW - 9 * HOUR }),
    row('pinned-run', { running: true, updatedAt: NOW - 8 * HOUR }),
    row('unread', { updatedAt: NOW - 5 * HOUR }),
    row('pinned-old', { updatedAt: NOW - 10 * HOUR }),
    row('read-new', { updatedAt: NOW }),
    row('read-old', { updatedAt: NOW - 12 * HOUR }),
  ])
  const statuses = statusesOf({ unread: true })
  const pinnedIds = new Set(['pinned-old', 'pinned-run'])
  const { rows } = model.deriveRows({ list, statuses, pinnedIds, config: {} })
  eq(rows.map((item) => item.id), ['pinned-run', 'run', 'unread', 'pinned-old', 'read-new', 'read-old'])
  assert.equal(rows.find((item) => item.id === 'pinned-run').pinned, true)
  assert.equal(rows.find((item) => item.id === 'pinned-old').pinned, true)
  assert.equal(rows.find((item) => item.id === 'read-new').pinned, false)

  const capped = model.deriveRows({
    list: listOf([
      row('run', { running: true }),
      row('pinned-read', { updatedAt: NOW - HOUR }),
      row('read', { updatedAt: NOW }),
    ]),
    pinnedIds: new Set(['pinned-read']),
    config: { doneLimit: 0 },
  })
  eq(capped.rows.map((item) => item.id), ['run', 'pinned-read'])
})

test('normalizePinned 去重、过滤坏值并保留最近上限', () => {
  eq(model.normalizePinned(null), [])
  eq(model.normalizePinned([' a ', 'a', '', 42, 'b']), ['a', 'b'])
  const many = Array.from({ length: 105 }, (_, index) => `s${index}`)
  const kept = model.normalizePinned(many)
  assert.equal(kept.length, 100)
  assert.equal(kept[0], 's5')
  assert.equal(kept[99], 's104')
})

test('出错的完成态是独立的红色状态，排在进行中之后、未读之前', () => {
  const list = listOf([
    row('run', { running: true, updatedAt: NOW - 9 * HOUR }),
    row('failed', { updatedAt: NOW - 8 * HOUR }),
    row('unread', { updatedAt: NOW - HOUR }),
    row('read', { updatedAt: NOW }),
  ])
  const statuses = new Map([
    ['failed', { completionUnread: true, completionFailed: true }],
    ['unread', { completionUnread: true, completionFailed: false }],
    ['read', { completionUnread: false, completionFailed: false }],
  ])
  const { rows } = model.deriveRows({ list, statuses, config: {} })
  eq(rows.map((item) => item.id), ['run', 'failed', 'unread', 'read'])
  eq(rows.map((item) => item.state), ['running', 'failed', 'unread', 'read'])

  // 出错比「未读」更优先：两者同时成立时只报错。
  const both = model.deriveRows({
    list: listOf([row('x', { updatedAt: NOW })]),
    statuses: new Map([['x', { completionUnread: true, completionFailed: true }]]),
    config: {},
  })
  assert.equal(both.rows[0].state, 'failed')
})

test('在跑与否以 sessionStatus 为准：列表行没有 running 字段时仍要出蓝色进行中', () => {
  // 真机上 sessions.list 不传 ids 时行上没有 running；只认行字段会全部漏成「已完成」。
  const list = listOf([row('a', { updatedAt: NOW - HOUR }), row('b', { updatedAt: NOW })])
  const statuses = new Map([
    ['a', { running: true }],
    ['b', { running: false }],
  ])
  const { rows } = model.deriveRows({ list, statuses, config: {} })
  eq(rows.map((item) => item.id), ['a', 'b'])
  eq(rows.map((item) => item.state), ['running', 'read'])

  // 行上的 running 仍然有效（带 ids 的列表就是这么给的）。
  const fallback = model.deriveRows({ list: listOf([row('c', { running: true })]), statuses: new Map(), config: {} })
  assert.equal(fallback.rows[0].state, 'running')

  // 两处都为真时不重复、不出两个蓝色分组。
  const both = model.deriveRows({
    list: listOf([row('d', { running: true })]),
    statuses: new Map([['d', { running: true }]]),
    config: {},
  })
  assert.equal(both.rows.length, 1)
  assert.equal(both.rows[0].state, 'running')
})

test('没有 sessionStatus 服务时靠本地记账：默认已读，记账里的才是未读', () => {
  const list = listOf([row('a', { updatedAt: NOW }), row('b', { updatedAt: NOW })])
  // 服务缺失 + 没有记账 → 一律已读（满屏绿点比没有绿点更糟）。
  eq(model.deriveRows({ list, config: {} }).rows.map((item) => item.state), ['read', 'read'])
  // 服务缺失 + 本地记账里有 b → b 未读。
  assert.equal(model.deriveRows({ list, localUnread: new Set(['b']), config: {} }).rows[0].state, 'unread')
  // 服务在但没有这条会话的记录 → 已读。
  eq(model.deriveRows({ list, statuses: new Map(), config: {} }).rows.map((item) => item.state), ['read', 'read'])
  // 官方说未读 → 未读。
  eq(model.deriveRows({ list, statuses: statusesOf({ a: true }), config: {} }).rows.map((item) => item.state), ['unread', 'read'])
})

test('本地未读记账只在运行边沿产生，打开会话就清掉', () => {
  const last = new Map()
  const ledger = new Map()
  const running = listOf([row('a', { running: true }), row('b', { running: true })])
  // 首次观测：不算边沿。
  assert.equal(model.updateUnreadEdges(last, ledger, running, undefined, NOW), false)
  assert.equal(ledger.size, 0)
  // a 停了（不是当前视图）→ 记未读；b 还在跑。
  const settled = listOf([row('a', { updatedAt: NOW }), row('b', { running: true })])
  assert.equal(model.updateUnreadEdges(last, ledger, settled, 'b', NOW), true)
  eq([...ledger.keys()], ['a'])
  // 打开 a → 记账清掉。
  assert.equal(model.updateUnreadEdges(last, ledger, settled, 'a', NOW), true)
  assert.equal(ledger.size, 0)
  // 边沿之后再跑再停 → 又记一笔。
  const rerun = listOf([row('a', { running: true, updatedAt: NOW }), row('b', { running: true })])
  model.updateUnreadEdges(last, ledger, rerun, 'b', NOW)
  const again = listOf([row('a', { updatedAt: NOW + 1 }), row('b', { running: true })])
  model.updateUnreadEdges(last, ledger, again, 'b', NOW + 1)
  eq([...ledger.keys()], ['a'])
})

test('子代理 / 已归档 / 空白未开始 的会话不进标签条', () => {
  const list = listOf([
    row('sub', { origin: 'subagent', running: true }),
    row('archived', { updatedAt: NOW }),
    row('blank', { blank: true }),
    row('blankRunning', { blank: true, running: true, updatedAt: NOW - 2 * HOUR }),
    row('real', { updatedAt: NOW }),
  ])
  const { rows } = model.deriveRows({ list, archivedIds: ['archived'], config: {} })
  eq(rows.map((item) => item.id), ['blankRunning', 'real'])
})

test('已完成会话按 doneLimit 截断，0 表示只留进行中与待选择', () => {
  const list = listOf([
    row('run', { running: true, updatedAt: NOW - 3 * HOUR }),
    row('d1', { updatedAt: NOW }),
    row('d2', { updatedAt: NOW - HOUR }),
    row('d3', { updatedAt: NOW - 2 * HOUR }),
  ])
  eq(model.deriveRows({ list, config: { doneLimit: 2 } }).rows.map((item) => item.id), ['run', 'd1', 'd2'])
  eq(model.deriveRows({ list, config: { doneLimit: 0 } }).rows.map((item) => item.id), ['run'])
})

test('关闭的标签离开顶栏，关闭之后又开跑一轮时自动回来', () => {
  const running = listOf([row('s1', { running: true, updatedAt: NOW - HOUR })])
  const closedAt = { s1: NOW - HOUR }
  const first = model.deriveRows({ list: running, closedAt, config: {} })
  eq(first.rows, [])
  eq(first.closedRows.map((item) => item.id), ['s1'])

  const stillRunning = model.deriveRows({
    list: listOf([row('s1', { running: true, updatedAt: NOW - HOUR })]),
    closedAt,
    config: {},
  })
  eq(stillRunning.rows, [])

  const restarted = model.deriveRows({
    list: listOf([row('s1', { running: true, updatedAt: NOW })]),
    closedAt,
    runStartedAt: new Map([['s1', NOW]]),
    config: {},
  })
  eq(restarted.rows.map((item) => item.id), ['s1'])
  eq(restarted.closedRows, [])
})

test('runStartedAt 决定进行中会话的先后：越晚开始越靠前', () => {
  const list = listOf([
    row('x', { running: true, updatedAt: NOW }),
    row('y', { running: true, updatedAt: NOW }),
    row('z', { running: true, updatedAt: NOW }),
  ])
  const { rows } = model.deriveRows({
    list,
    runStartedAt: new Map([['x', NOW - 2 * HOUR], ['y', NOW - 3 * HOUR], ['z', NOW - 30 * MINUTE]]),
    config: {},
  })
  eq(rows.map((item) => item.id), ['z', 'x', 'y'])
})

test('进行中排序用 lastPromptAt，不被运行中的 updatedAt 活动时间干扰', () => {
  const T17 = new Date(2026, 11, 14, 20, 17, 0).getTime()
  const T18 = T17 + MINUTE
  const task17 = row('task-17m', {
    running: true,
    // 17 分开始但一直有输出，活动时间比 18 分开始的会话还新。
    updatedAt: T18 + 5 * MINUTE,
    projectionValues: { sessionListMetadata: { blank: false, lastPromptAt: T17 } },
  })
  const task18 = row('task-18m', {
    running: true,
    updatedAt: T18,
    projectionValues: { sessionListMetadata: { blank: false, lastPromptAt: T18 } },
  })
  const list = listOf([task17, task18])
  const map = new Map()
  assert.equal(model.trackRunStarts(map, list, NOW), true)
  eq(map.get('task-17m'), T17)
  eq(map.get('task-18m'), T18)
  const { rows } = model.deriveRows({ list, runStartedAt: map, config: {} })
  eq(rows.map((item) => item.id), ['task-18m', 'task-17m'])

  // 较早开始的会话继续产出活动：updatedAt 变大，但排序和开始时间不应被它带跑。
  const laterActivity = listOf([
    row('task-17m', {
      running: true,
      updatedAt: NOW,
      projectionValues: { sessionListMetadata: { blank: false, lastPromptAt: T17 } },
    }),
    task18,
  ])
  assert.equal(model.trackRunStarts(map, laterActivity, NOW), false)
  const after = model.deriveRows({ list: laterActivity, runStartedAt: map, config: {} })
  eq(after.rows.map((item) => item.id), ['task-18m', 'task-17m'])
})

test('splitRows 截出顶栏与 > 面板两段，并把条数夹进范围', () => {
  const rows = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  eq(model.splitRows(rows, 2).visible.map((item) => item.id), ['a', 'b'])
  eq(model.splitRows(rows, 2).overflow.map((item) => item.id), ['c', 'd'])
  assert.equal(model.splitRows(rows, 0).visible.length, 1)
  assert.equal(model.splitRows(rows, 999).overflow.length, 0)
  // 坏值回落到默认条数（6），行数不足时就是全部可见。
  assert.equal(model.splitRows(rows, Number.NaN).visible.length, 4)
  assert.equal(model.splitRows(rows, 0).overflow.length, 3)
})

test('pageRows 每次移动一格，并夹在首尾页内', () => {
  const rows = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const first = model.pageRows(rows, 0, 2)
  eq(first.visible.map((item) => item.id), ['a', 'b'])
  eq(first.before, [])
  eq(first.after.map((item) => item.id), ['c', 'd'])
  assert.equal(first.start, 0)
  assert.equal(first.maxStart, 2)

  const middle = model.pageRows(rows, 1, 2)
  eq(middle.visible.map((item) => item.id), ['b', 'c'])
  eq(middle.before.map((item) => item.id), ['a'])
  eq(middle.after.map((item) => item.id), ['d'])

  const last = model.pageRows(rows, 99, 2)
  eq(last.visible.map((item) => item.id), ['c', 'd'])
  assert.equal(last.start, 2)
  assert.equal(model.pageRows(rows, -3, 2).start, 0)
  assert.equal(model.pageRows(rows, 0, 999).maxStart, 0)
})

test('过去的会话：只取回看窗口内、不在顶栏上、未关闭未归档的会话', () => {
  const list = listOf([
    row('onbar', { updatedAt: NOW - HOUR }),
    row('closed', { updatedAt: NOW - 2 * HOUR }),
    row('archived', { updatedAt: NOW - 2 * HOUR }),
    row('sub', { origin: 'subagent', updatedAt: NOW - 2 * HOUR }),
    row('blank', { blank: true, updatedAt: NOW - 2 * HOUR }),
    row('yesterday', { updatedAt: NOW - 20 * HOUR }),
    row('twoDaysAgo', { updatedAt: NOW - 2 * DAY + HOUR }),
    row('tooOld', { updatedAt: NOW - 3 * DAY }),
  ])
  const history = model.deriveHistory({
    list,
    closedAt: { closed: NOW - HOUR },
    archivedIds: ['archived'],
    onBar: new Set(['onbar']),
    days: 2,
    now: NOW,
  })
  eq(history.map((item) => item.id), ['yesterday', 'twoDaysAgo'])
  // 回看 1 天时只剩昨天那条。
  eq(model.deriveHistory({ list, closedAt: { closed: NOW }, archivedIds: ['archived'], onBar: ['onbar'], days: 1, now: NOW }).map((item) => item.id), ['yesterday'])
})

test('dayKeyOf / dayLabelOf 按本地日历日分组', () => {
  const key = model.dayKeyOf(NOW)
  eq(key, '2026-12-14')
  const labels = []
  const t = (name, vars) => (name === 'history.today' ? '今天' : name === 'history.yesterday' ? '昨天' : `${vars.m}月${vars.d}日`)
  labels.push(model.dayLabelOf(NOW, NOW, t))
  labels.push(model.dayLabelOf(NOW - DAY, NOW, t))
  labels.push(model.dayLabelOf(NOW - 3 * DAY, NOW, t))
  eq(labels, ['今天', '昨天', '12月11日'])
})

test('normalizeConfig 夹住坏值、保留默认，并校验标题选项', () => {
  eq(model.normalizeConfig(null), {
    schemaVersion: 1,
    caption: 'sessions',
    captionColor: '#8b95a5',
    fontSize: 0,
    activeColor: '#4176e6',
    visibleTabs: 6,
    doneLimit: 12,
    historyDays: 2,
    followSidebar: true,
    attentionFirst: false,
  })
  eq(model.normalizeConfig({ visibleTabs: 99, doneLimit: -5, attentionFirst: 'yes' }), {
    schemaVersion: 1,
    caption: 'sessions',
    captionColor: '#8b95a5',
    fontSize: 0,
    activeColor: '#4176e6',
    visibleTabs: 12,
    doneLimit: 0,
    historyDays: 2,
    followSidebar: true,
    attentionFirst: false,
  })
  eq(model.normalizeConfig({ visibleTabs: 3.7, doneLimit: 4.2, historyDays: 0, caption: '状态' }), {
    schemaVersion: 1,
    caption: 'sessions',
    captionColor: '#8b95a5',
    fontSize: 0,
    activeColor: '#4176e6',
    visibleTabs: 3,
    doneLimit: 4,
    historyDays: 1,
    followSidebar: true,
    attentionFirst: false,
  })
  assert.equal(model.normalizeConfig({ caption: 'status' }).caption, 'status')
  assert.equal(model.normalizeConfig({ caption: 'none' }).caption, 'none')
  assert.equal(model.normalizeConfig({ historyDays: 99 }).historyDays, 30)
  assert.equal(model.normalizeConfig({ followSidebar: false }).followSidebar, false)
  assert.equal(model.normalizeConfig({ followSidebar: 'no' }).followSidebar, true)
})

test('外观配置：标题默认中性色、外框默认蓝、字号默认跟随应用，坏值回落', () => {
  const defaults = model.normalizeConfig({})
  assert.equal(defaults.captionColor, '#8b95a5')
  assert.equal(defaults.activeColor, '#4176e6')
  assert.equal(defaults.fontSize, 0, '0 表示跟随应用，不写死字号')

  // 正常颜色（大写 / 三位缩写都接受并归一化）。
  assert.equal(model.normalizeConfig({ captionColor: '#FF00AA' }).captionColor, '#ff00aa')
  assert.equal(model.normalizeConfig({ captionColor: '#abc' }).captionColor, '#aabbcc')
  // 无 schemaVersion 的旧配置里，#22c55e 视为 0.5.0 的旧默认绿，迁移到中性默认。
  assert.equal(model.normalizeConfig({ captionColor: '#22c55e' }).captionColor, '#8b95a5')
  assert.equal(model.normalizeConfig({ captionColor: '#16a34a' }).captionColor, '#16a34a')
  // 新 schema 下用户主动选择 #22c55e 必须保留，且再归一化一轮也不能被改掉。
  const chosenGreen = model.normalizeConfig({ schemaVersion: 1, captionColor: '#22c55e' })
  assert.equal(chosenGreen.captionColor, '#22c55e')
  assert.equal(chosenGreen.schemaVersion, 1)
  assert.equal(model.normalizeConfig(chosenGreen).captionColor, '#22c55e')
  assert.equal(model.normalizeConfig({ activeColor: '  #123456  ' }).activeColor, '#123456')
  // 非法颜色回落到各自的默认色。
  assert.equal(model.normalizeConfig({ captionColor: 'red' }).captionColor, '#8b95a5')
  assert.equal(model.normalizeConfig({ captionColor: '#12345' }).captionColor, '#8b95a5')
  assert.equal(model.normalizeConfig({ captionColor: 42 }).captionColor, '#8b95a5')
  assert.equal(model.normalizeConfig({ activeColor: '#xyzxyz' }).activeColor, '#4176e6')
  assert.equal(model.normalizeConfig({ activeColor: null }).activeColor, '#4176e6')

  // 字号：0 / 负数 / 非数字 = 跟随应用；正数取整并夹进 9–20。
  assert.equal(model.normalizeConfig({ fontSize: 16 }).fontSize, 16)
  assert.equal(model.normalizeConfig({ fontSize: 13.9 }).fontSize, 13)
  assert.equal(model.normalizeConfig({ fontSize: 99 }).fontSize, 20)
  assert.equal(model.normalizeConfig({ fontSize: 3 }).fontSize, 9)
  assert.equal(model.normalizeConfig({ fontSize: -2 }).fontSize, 0)
  assert.equal(model.normalizeConfig({ fontSize: '16' }).fontSize, 0)
  assert.equal(model.normalizeConfig({ fontSize: null }).fontSize, 0)
  assert.equal(model.normalizeConfig({ fontSize: Number.NaN }).fontSize, 0)
})

test('侧栏行定位：按 data-row-key 精确命中会话行与工作区分组行', () => {
  /** 造一个只有 querySelectorAll 的假文档。 */
  const doc = {
    rows: [
      { dataset: { rowKey: 'workspace:w1' } },
      { dataset: { rowKey: 'session:s1' } },
      { dataset: { rowKey: 'session:s2' } },
    ],
    querySelectorAll() { return this.rows },
  }
  assert.equal(model.findRowByKey(doc, 'session:s2'), doc.rows[2])
  assert.equal(model.findRowByKey(doc, 'session:nope'), null)
  assert.equal(model.findRowByKey(null, 'session:s1'), null)
  assert.equal(model.findRowByKey({ querySelectorAll() { throw new Error('boom') } }, 'session:s1'), null)

  const snapshot = { items: [{ workspaceId: 'w1', sessionIds: ['s1'] }, { workspaceId: 'w2', sessionIds: ['s2'] }] }
  assert.equal(model.owningWorkspaceIdOf(snapshot, 's2'), 'w2')
  assert.equal(model.owningWorkspaceIdOf(snapshot, 's9'), '')
  assert.equal(model.owningWorkspaceIdOf(undefined, 's1'), null)
})

test('normalizeClosed 丢掉坏值并按时间保留最新若干条', () => {
  eq(model.normalizeClosed(null), {})
  eq(model.normalizeClosed({ a: 5, b: 'x', c: -1, '': 3 }), { a: 5 })
  const many = {}
  for (let index = 0; index < 260; index += 1) many[`s${index}`] = index + 1
  const kept = model.normalizeClosed(many)
  assert.equal(Object.keys(kept).length, 200)
  assert.equal(Object.hasOwn(kept, 's259'), true)
  assert.equal(Object.hasOwn(kept, 's0'), false)
})

test('trackRunStarts 记录新开跑的会话、清掉已停止的会话', () => {
  const map = new Map()
  const list = listOf([
    row('a', { running: true, updatedAt: 1_234 }),
    row('b', { running: false, updatedAt: 2_000 }),
  ])
  assert.equal(model.trackRunStarts(map, list, 9_999), true)
  assert.equal(map.get('a'), 1_234)
  assert.equal(map.has('b'), false)
  assert.equal(model.trackRunStarts(map, list, 9_999), false, '没有变化时不应报变化')
  const stopped = listOf([row('a', { running: false, updatedAt: 5_000 })])
  assert.equal(model.trackRunStarts(map, stopped, 9_999), true)
  assert.equal(map.size, 0)
})

test('工作区标题：注册表优先，cwd 末段兜底，题目进悬停提示', () => {
  const workspaceOf = model.workspaceIndexOf([
    { workspaceId: 'w1', title: '默认工作区', sessionIds: ['s1'] },
    { workspaceId: 'w2', title: '  ', sessionIds: ['s2'] },
    { workspaceId: 'w3', title: '另一个项目', sessionIds: ['s3'] },
  ])
  assert.equal(workspaceOf({ id: 's1' }), '默认工作区')
  assert.equal(workspaceOf({ id: 's3' }), '另一个项目')
  // 注册表里没有、或标题是空白 → 回落到 cwd 末段。
  assert.equal(workspaceOf({ id: 's9', cwd: 'C:\\work\\my-project\\' }), 'my-project')
  assert.equal(workspaceOf({ id: 's2' }), '')
  eq(model.workspaceIndexOf(undefined)({ id: 'x' }), '')

  const t = (name) => ({ 'state.read': '已完成', 'state.running': '进行中' })[name] ?? name
  const tip = model.tooltipOf({ title: '写点东西', workspace: '默认工作区', state: 'read' }, t)
  eq(tip, '写点东西\n默认工作区 · 已完成')
  // 没有工作区时不出现空的那一段。
  eq(model.tooltipOf({ title: 'X', workspace: '', state: 'running' }, t), 'X\n进行中')
})

test('损坏的快照不会抛错', () => {
  eq(model.deriveRows({}).rows, [])
  eq(model.deriveRows({ list: { byId: null } }).rows, [])
  eq(model.deriveRows({ list: { byId: { bad: null } } }).rows, [])
  eq(model.deriveHistory({}), [])
  eq(model.deriveHistory({ list: { byId: { bad: null } } }), [])
})

test('状态表为普通对象时也能识别进行中', () => {
  const list = listOf([row('live', { updatedAt: NOW - 60 * 1000 })])
  const statuses = { live: { running: true } }
  const starts = new Map()
  assert.equal(model.trackRunStarts(starts, list, NOW, statuses), true)
  assert.equal(starts.has('live'), true)
  eq(
    model.deriveHistory({ list, onBar: [], days: 2, now: NOW, statuses }).map((item) => [item.id, item.state]),
    [['live', 'running']],
  )
})

test('运行边沿表与本地未读记账会清理已经从列表消失的会话', () => {
  const lastRunning = new Map([['gone', true]])
  const ledger = new Map([['gone', NOW]])
  const list = listOf([row('alive', { running: true })])
  assert.equal(model.updateUnreadEdges(lastRunning, ledger, list, undefined, NOW), true)
  assert.equal(lastRunning.has('gone'), false)
  assert.equal(ledger.has('gone'), false)
  assert.equal(lastRunning.get('alive'), true)
})

test('发布元数据、版本和本地化详情路径保持一致', () => {
  const root = new URL('../', import.meta.url)
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  assert.ok(SOURCE.includes(`const PLUGIN_VERSION = '${pkg.version}'`), 'client.js 的插件版本号应与 package.json 一致')

  const zh = JSON.parse(readFileSync(new URL('locale/zh.json', root), 'utf8'))
  const en = JSON.parse(readFileSync(new URL('locale/en.json', root), 'utf8'))
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  assert.deepEqual(Object.keys(zh.meta).sort(), Object.keys(en.meta).sort())
  assert.equal(zh.meta.detail, 'docs/DETAIL.zh.md')
  assert.equal(en.meta.detail, 'docs/DETAIL.md')
  assert.equal(existsSync(new URL(zh.meta.detail, root)), true)
  assert.equal(existsSync(new URL(en.meta.detail, root)), true)
})
