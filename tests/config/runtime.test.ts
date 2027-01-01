/**
 * 运行时配置优先级：window.__APP_CONFIG__ > 构建期 VITE_* > 调用方默认值。
 * 用 esbuild + node 执行（与 tests/customization 同法），不需要浏览器。
 */
import { getRuntimeConfig, runtimeString, runtimePath } from '../../src/config/runtime'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

function setRuntime(value: unknown): void {
  ;(globalThis as unknown as { window?: unknown }).window = { __APP_CONFIG__: value }
}

function clearRuntime(): void {
  ;(globalThis as unknown as { window?: unknown }).window = undefined
}

// 1. 运行时值优先于构建期值与默认值
setRuntime({ ssoBasePath: 'https://sso.example.com/sso' })
assert(runtimeString('ssoBasePath', '/build-time', '/default') === 'https://sso.example.com/sso',
  '运行时值应优先')

// 2. 运行时为空字符串时回退构建期值
setRuntime({ ssoBasePath: '   ' })
assert(runtimeString('ssoBasePath', '/build-time', '/default') === '/build-time',
  '运行时空白值应回退构建期值')

// 3. 运行时与构建期都为空时回退默认值
setRuntime({})
assert(runtimeString('ssoBasePath', undefined, '/default') === '/default',
  '都为空时应回退默认值')

// 4. 没有 window 时不抛异常，按默认值处理
clearRuntime()
assert(runtimeString('ssoBasePath', '', '/default') === '/default',
  '无 window 环境应回退默认值')

// 5. 运行时配置不是对象时忽略
setRuntime('not-an-object')
assert(getRuntimeConfig().ssoBasePath === undefined, '非对象配置应被忽略')
assert(runtimeString('ssoBasePath', undefined, '/default') === '/default',
  '非对象配置应回退默认值')

// 6. runtimePath 归一尾斜杠（相对路径）
setRuntime({ ssoBasePath: '/sso/' })
assert(runtimePath('ssoBasePath', undefined, '/sso') === '/sso', '相对路径应去尾斜杠')

// 7. runtimePath 归一尾斜杠（绝对 URL）
setRuntime({ ssoBasePath: 'https://sso.example.com/sso/' })
assert(runtimePath('ssoBasePath', undefined, '/sso') === 'https://sso.example.com/sso',
  '绝对 URL 应去尾斜杠且保留 origin/path')

// 8. 根路径 "/" 不能被归一成空串
setRuntime({ ssoBasePath: '/' })
assert(runtimePath('ssoBasePath', undefined, '/sso') === '/', '根路径应保留')

// 9. 非法值跳过，回退到构建期值
setRuntime({ ssoBasePath: 'not a url' })
assert(runtimePath('ssoBasePath', '/build', '/sso') === '/build', '非法运行时值应回退构建期值')

// 10. 运行时与构建期都非法时回退默认值
setRuntime({ ssoBasePath: 'javascript:alert(1)' })
assert(runtimePath('ssoBasePath', 'ftp://bad', '/sso') === '/sso', '非法值一律回退默认值')

console.log('runtime.test: 10 assertions passed')
