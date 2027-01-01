/**
 * 请求地址的运行时前缀替换：把代码里写死的 /sso、/am 换成部署时配置的基地址。
 * 用 esbuild + node 执行，不需要浏览器。
 */
import { applyBasePrefix, DEFAULT_AM_PREFIX, DEFAULT_SSO_PREFIX } from '../../src/request/base-prefix'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

// 1. 默认前缀等于代码里的写法时原样返回
assert(applyBasePrefix('/sso/kisso/token/verify', '/sso', '/am') === '/sso/kisso/token/verify',
  '默认前缀下不应改动路径')

// 2. SSO 前缀换成绝对地址
assert(applyBasePrefix('/sso/kisso/token/verify', 'https://sso.example.com/sso', '/am')
  === 'https://sso.example.com/sso/kisso/token/verify', 'SSO 前缀应替换为运行时基地址')

// 3. AM 前缀换成绝对地址
assert(applyBasePrefix('/am/api/v1/internal/dashboard/nav', '/sso', 'https://am.example.com/am')
  === 'https://am.example.com/am/api/v1/internal/dashboard/nav', 'AM 前缀应替换为运行时基地址')

// 4. 前缀本身（不带后续路径）也要替换
assert(applyBasePrefix('/sso', 'https://sso.example.com/sso', '/am') === 'https://sso.example.com/sso',
  '裸前缀应被替换')

// 5. 相似前缀不能被误命中
assert(applyBasePrefix('/ssomething/x', 'https://sso.example.com/sso', '/am') === '/ssomething/x',
  '/ssomething 不是 /sso 前缀')
assert(applyBasePrefix('/amount/x', '/sso', 'https://am.example.com/am') === '/amount/x',
  '/amount 不是 /am 前缀')

// 6. 无关地址原样返回
assert(applyBasePrefix('/favicon.ico', 'https://sso.example.com/sso', 'https://am.example.com/am')
  === '/favicon.ico', '无关地址不应被改写')

// 7. 常量与替换口径一致
assert(DEFAULT_SSO_PREFIX === '/sso' && DEFAULT_AM_PREFIX === '/am', '默认前缀常量应与既有代码一致')

console.log('api-base.test: 8 assertions passed')
