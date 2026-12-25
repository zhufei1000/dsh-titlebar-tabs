/**
 * 浏览器交互冒烟测试：用真实的 Chromium / Edge 跑 `scene=keyboard`、`scene=layout` 和 `scene=pager`。
 *
 * 不引入 Playwright / Puppeteer：启动本机已有的无头浏览器，用 `--dump-dom`
 * 读取夹具输出的 `<pre id="keyboard-result">`。没有浏览器时本地跳过；
 * CI 可设置 `BROWSER_REQUIRED=1` 强制要求。
 *
 * 运行：node test/browser.test.mjs
 * 指定浏览器：BROWSER_BIN=/path/to/chrome node test/browser.test.mjs
 */

import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { startHarnessServer } from '../tools/harness/serve.mjs'

const BROWSER_CANDIDATES = [
  process.env.BROWSER_BIN,
  process.env.CHROME_BIN,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'msedge',
  'chrome',
  'google-chrome',
  'chromium',
]

function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (candidate === undefined || candidate === null || candidate === '') continue
    if (candidate.includes('/') || candidate.includes('\\')) {
      if (existsSync(candidate)) return candidate
      continue
    }
    const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', [candidate], {
      encoding: 'utf8',
      windowsHide: true,
    })
    if (probe.status === 0) {
      const found = probe.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean)
      if (found !== undefined) return found
    }
  }
  return null
}

function decodeHtml(text) {
  return text
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
}

/**
 * 运行无头浏览器并取出指定场景结果。
 * @param {string} browser 浏览器路径。
 * @param {number} port 夹具端口。
 * @param {string} scene 场景名。
 * @param {string} resultId 结果 pre 的 id。
 * @returns {Promise<{data: object, html: string}>} 结果。
 */
function runScene(browser, port, scene, resultId) {
  const profile = mkdtempSync(join(tmpdir(), 'dsh-tabs-browser-'))
  const url = `http://127.0.0.1:${port}/tools/harness/index.html?scene=${scene}&cb=${Date.now()}`
  return new Promise((resolve, reject) => {
    const child = spawn(browser, [
      '--headless',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profile}`,
      '--virtual-time-budget=9000',
      '--dump-dom',
      url,
    ], { windowsHide: true })
    let html = ''
    let stderr = ''
    let timer = null
    const cleanup = () => {
      if (timer !== null) clearTimeout(timer)
      rmSync(profile, { recursive: true, force: true })
    }
    child.stdout.on('data', (chunk) => { html += chunk.toString('utf8') })
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8') })
    child.on('error', (error) => {
      cleanup()
      reject(error)
    })
    child.on('close', (code) => {
      cleanup()
      try {
        const match = new RegExp(`<pre id="${resultId}">([\\s\\S]*?)</pre>`).exec(html)
        assert.ok(match, `浏览器没有输出 ${scene} 结果（exit ${code}）\n${stderr.slice(-2000)}`)
        resolve({ data: JSON.parse(decodeHtml(match[1])), html })
      } catch (error) {
        reject(error)
      }
    })
    timer = setTimeout(() => {
      child.kill()
      cleanup()
      reject(new Error('浏览器在 40 秒内没有退出'))
    }, 40000)
  })
}

test('浏览器键盘可达性：方向键、Delete、菜单焦点与 Esc', { timeout: 90000 }, async (t) => {
  const browser = findBrowser()
  if (browser === null) {
    if (process.env.BROWSER_REQUIRED === '1') {
      assert.fail('BROWSER_REQUIRED=1，但没有找到 Chrome / Edge；请设置 BROWSER_BIN。')
    }
    t.skip('没有找到 Chrome / Edge；设置 BROWSER_BIN 或安装 Chrome 后可跑。')
    return
  }

  const server = await startHarnessServer(0)
  const port = server.address().port
  try {
    const { data } = await runScene(browser, port, 'keyboard', 'keyboard-result')
    assert.equal(data.ok, true, JSON.stringify(data, null, 2))
    const steps = new Map((data.steps ?? []).map((step) => [step.step, step]))
    assert.equal(steps.get('initial')?.closeTabIndex, '0')
    assert.equal(steps.get('arrowRight')?.closeTabIndex, '0', '移动焦点后，该标签的关闭按钮应进入 Tab 序列')
    assert.equal(steps.get('delete')?.activeClass, 'dsh-stabs__tabMain', 'Delete 后焦点应回到相邻标签')
    assert.equal(steps.get('menuOpen')?.role, 'dialog')
    assert.equal(steps.get('menuOpen')?.activeClass, 'dsh-stabs__menuRow')
    assert.equal(steps.get('escape')?.open, false)
    assert.equal(steps.get('escape')?.activeClass, 'dsh-stabs__history')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('布局重连：侧栏宽度变化、菜单替换和多窗口配置同步', { timeout: 90000 }, async (t) => {
  const browser = findBrowser()
  if (browser === null) {
    if (process.env.BROWSER_REQUIRED === '1') {
      assert.fail('BROWSER_REQUIRED=1，但没有找到 Chrome / Edge；请设置 BROWSER_BIN。')
    }
    t.skip('没有找到 Chrome / Edge；设置 BROWSER_BIN 或安装 Chrome 后可跑。')
    return
  }

  const server = await startHarnessServer(0)
  const port = server.address().port
  try {
    const { data } = await runScene(browser, port, 'layout', 'layout-result')
    assert.equal(data.ok, true, JSON.stringify(data, null, 2))
    const steps = new Map((data.steps ?? []).map((step) => [step.step, step]))
    assert.equal(steps.get('initial')?.align, 'sidebar')
    assert.ok(steps.get('wider')?.firstTabLeft > steps.get('initial')?.firstTabLeft)
    assert.ok(steps.get('menuReplaced')?.barLeft > steps.get('initial')?.barLeft)
    assert.equal(steps.get('storage')?.caption, '会话状态')
    assert.equal(steps.get('storage')?.tabs, 7)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('分页滑条：> 移动一格、< 回退，分割线跟随已读分组', { timeout: 90000 }, async (t) => {
  const browser = findBrowser()
  if (browser === null) {
    if (process.env.BROWSER_REQUIRED === '1') {
      assert.fail('BROWSER_REQUIRED=1，但没有找到 Chrome / Edge；请设置 BROWSER_BIN。')
    }
    t.skip('没有找到 Chrome / Edge；设置 BROWSER_BIN 或安装 Chrome 后可跑。')
    return
  }

  const server = await startHarnessServer(0)
  const port = server.address().port
  try {
    const { data } = await runScene(browser, port, 'pager', 'pager-result')
    assert.equal(data.ok, true, JSON.stringify(data, null, 2))
    const steps = new Map((data.steps ?? []).map((step) => [step.step, step]))
    assert.equal(steps.get('initial')?.divider, 1)
    assert.equal(steps.get('initial')?.prev, false)
    assert.equal(steps.get('next')?.prev, true)
    assert.equal(steps.get('next')?.divider, 1)
    assert.equal(steps.get('next')?.prevBesideDivider, true)
    assert.notEqual(
      steps.get('next')?.dividerColor,
      steps.get('next')?.captionColor,
      '已读分割线应使用中性短胶囊，而不是标题色',
    )
    assert.notEqual(
      steps.get('next')?.dividerColor,
      'rgba(0, 0, 0, 0)',
      '已读分割线必须有可见的中性色',
    )
    assert.equal(
      steps.get('next')?.captionColor,
      'rgb(91, 102, 117)',
      '默认标题应跟随主题次级文字色',
    )
    assert.deepEqual(
      steps.get('next')?.titles?.slice(0, 6),
      steps.get('initial')?.titles?.slice(0, 6),
      '分页不应隐藏进行中 / 未读的优先级会话',
    )
    assert.deepEqual(
      steps.get('next')?.widths?.slice(0, 6),
      steps.get('initial')?.widths?.slice(0, 6),
      '分页不应让进行中 / 未读的优先级会话变宽或变窄',
    )
    assert.notEqual(steps.get('next')?.titles?.at(-1), steps.get('initial')?.titles?.at(-1))
    assert.equal(steps.get('back')?.prev, false)
    assert.deepEqual(steps.get('back')?.titles, steps.get('initial')?.titles)
    assert.deepEqual(
      steps.get('back')?.widths?.slice(0, 6),
      steps.get('initial')?.widths?.slice(0, 6),
      '回到第一页也不应让优先级会话变宽或变窄',
    )
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('置顶交互：点击图钉置顶、分组分割线、持久化与取消置顶', { timeout: 90000 }, async (t) => {
  const browser = findBrowser()
  if (browser === null) {
    if (process.env.BROWSER_REQUIRED === '1') {
      assert.fail('BROWSER_REQUIRED=1，但没有找到 Chrome / Edge；请设置 BROWSER_BIN。')
    }
    t.skip('没有找到 Chrome / Edge；设置 BROWSER_BIN 或安装 Chrome 后可跑。')
    return
  }

  const server = await startHarnessServer(0)
  const port = server.address().port
  try {
    const { data } = await runScene(browser, port, 'pin', 'pin-result')
    assert.equal(data.ok, true, JSON.stringify(data, null, 2))
    const steps = new Map((data.steps ?? []).map((step) => [step.step, step]))
    assert.equal(steps.get('initial')?.pinned, null)
    assert.equal(steps.get('pinned')?.pinned, '1')
    assert.equal(steps.get('pinned')?.mark, true)
    assert.equal(steps.get('pinned')?.pinDividers, 1)
    assert.equal(steps.get('pinned')?.readDividers, 1)
    assert.equal(steps.get('pinned')?.stored, '["s-read-1"]')
    assert.equal(steps.get('unpinned')?.pinned, null)
    assert.equal(steps.get('unpinned')?.pinDividers, 0)
    assert.equal(steps.get('unpinned')?.stored, '[]')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('只有已读会话时，置顶分组的分割线图标仍然显示', { timeout: 90000 }, async (t) => {
  const browser = findBrowser()
  if (browser === null) {
    if (process.env.BROWSER_REQUIRED === '1') {
      assert.fail('BROWSER_REQUIRED=1，但没有找到 Chrome / Edge；请设置 BROWSER_BIN。')
    }
    t.skip('没有找到 Chrome / Edge；设置 BROWSER_BIN 或安装 Chrome 后可跑。')
    return
  }

  const server = await startHarnessServer(0)
  const port = server.address().port
  try {
    const { data } = await runScene(browser, port, 'pin-only', 'pin-only-result')
    assert.equal(data.ok, true, JSON.stringify(data, null, 2))
    const steps = new Map((data.steps ?? []).map((step) => [step.step, step]))
    assert.equal(steps.get('initial')?.pinDividers, 0)
    assert.equal(steps.get('pinned')?.pinDividers, 1)
    assert.equal(steps.get('pinned')?.pinned, '1')
    assert.equal(steps.get('pinned')?.order?.[0], '读 StateDot 的转圈配方')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
