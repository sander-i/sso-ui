/**
 * 生日照片墙缩略图插件。
 *
 * dev 启动、构建开始、以及往 `src/static/login/wall/`（含 `wall/person/` 子目录）
 * 新增/修改/删除图片时，自动调用 `scripts/wall_thumbs.py` 生成
 * `src/static/login/wall-opt/` 缩略图。LoginShell 只 import 缩略图目录，
 * 避免解码 3–23MB 的手机原图导致切主题卡顿。
 *
 * Python 缺失时只告警，不阻塞 dev/build（已提交的缩略图仍可用）。
 */
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const WALL_RE = /[\\/]src[\\/]static[\\/]login[\\/]wall[\\/].*\.(?:jpe?g|png|webp|avif)$/i

export function wallThumbs() {
  let timer
  let running = false

  const run = (server) => {
    if (running) return
    running = true
    const script = resolve(process.cwd(), 'scripts/wall_thumbs.py')
    const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
    const child = spawn(python, [script], { stdio: 'inherit' })
    child.on('error', (err) => {
      running = false
      console.warn(`[wall-thumbs] 无法运行 ${python}：${err.message}；可手动执行 npm run wall:thumbs`)
    })
    child.on('exit', (code) => {
      running = false
      if (code === 0 && server) server.ws.send({ type: 'full-reload' })
    })
  }

  const schedule = (server) => {
    clearTimeout(timer)
    timer = setTimeout(() => run(server), 400)
  }

  return {
    name: 'sso-wall-thumbs',
    buildStart() {
      run()
    },
    configureServer(server) {
      run(server)
      const onFile = (file) => {
        if (WALL_RE.test(file)) schedule(server)
      }
      server.watcher.on('add', onFile)
      server.watcher.on('change', onFile)
      server.watcher.on('unlink', onFile)
    },
  }
}
