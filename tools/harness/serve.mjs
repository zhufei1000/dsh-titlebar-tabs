/**
 * 渲染夹具的静态服务器（仅本机）。
 *
 * 用途：把插件目录挂到 http://127.0.0.1:<port>/ 上，供 headless 浏览器加载
 * `tools/harness/index.html`。用 HTTP 而不是 file://，是因为 `localStorage`
 * 在 file:// 上行为不一致，而插件要读它。
 *
 * 用法：node tools/harness/serve.mjs [port]
 */

import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const PORT = Number(process.argv[2] ?? 7801)

/** 最小 MIME 表：夹具只需要这几种。 */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
}

const handler = async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    // 交互场景把结果 POST 回来：`--dump-dom` 在有些 Edge 版本上什么都不输出，落盘最稳。
    if (request.method === 'POST' && url.pathname === '/report') {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const body = Buffer.concat(chunks).toString('utf8')
      await writeFile(join(ROOT, 'tools', 'harness', 'report.json'), body, 'utf8')
      response.writeHead(204).end()
      return
    }
    const relative = decodeURIComponent(url.pathname === '/' ? '/tools/harness/index.html' : url.pathname)
    const target = normalize(join(ROOT, relative))
    if (!target.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      response.writeHead(403).end('forbidden')
      return
    }
    const body = await readFile(target)
    response.writeHead(200, {
      'content-type': TYPES[extname(target)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    response.end(body)
  } catch (error) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end(`not found: ${String(error?.message ?? error)}`)
  }
}

/**
 * 启动夹具服务器。
 * @param {number} [port] 监听端口；0 表示让系统分配。
 * @returns {Promise<import('node:http').Server>} 已监听的服务器。
 */
export function startHarnessServer(port = PORT) {
  return new Promise((resolveServer, reject) => {
    const server = createServer(handler)
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolveServer(server))
  })
}

const isCli = process.argv[1] !== undefined
  && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isCli) {
  startHarnessServer(Number(process.argv[2] ?? PORT))
    .then((server) => {
      console.log(`harness: http://127.0.0.1:${server.address().port}/tools/harness/index.html`)
    })
    .catch((error) => {
      console.error(`harness failed: ${String(error?.message ?? error)}`)
      process.exitCode = 1
    })
}
