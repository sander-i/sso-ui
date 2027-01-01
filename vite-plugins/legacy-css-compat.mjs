/**
 * 旧内核 CSS 兼容后处理插件。
 *
 * 背景：Tailwind v4 产出的样式包在 @layer 里，而 @layer 需 Chromium 99+。
 * 低版本 WebView（如 Chrome 78）会丢弃整块 @layer 样式，导致页面只剩裸表单。
 *
 * 本插件在产物 CSS 上做两件事：
 * 1. 展开 @layer name { ... } 为裸规则，删除 @layer 顺序声明；
 * 2. 把 @container (min-width: X) 降级为 @media (min-width: X)。
 *
 * 为什么在产物上做而不是改构建链：Tailwind v4 的 @layer 是核心设计，无法关闭；
 * 降级 Tailwind 版本会牵动全部样式与哈希，风险远大于产物后处理。
 *
 * 注意：剥离 @layer 会改变层叠优先级（原本 layer 内样式低于未分层样式）。
 * 产物内所有 Tailwind 工具类与 Element Plus 覆盖都原本在 layer 中，
 * 剥离后统一按源序层叠——需以真实浏览器回归验证视觉无回退。
 */

/** 删除 `@layer a, b, c;` 顺序声明 */
function removeLayerStatements(css) {
  return css.replace(/@layer\s+[a-zA-Z0-9_,\s-]+;/g, '')
}

/** 递归展开 `@layer name { ... }`，保留内部规则 */
function expandLayerBlocks(css) {
  let result = ''
  let i = 0
  while (i < css.length) {
    const rest = css.slice(i)
    const m = /@layer\s+[a-zA-Z0-9_-]+\s*\{/.exec(rest)
    if (!m) {
      result += rest
      break
    }
    const start = i + m.index
    result += css.slice(i, start)

    const bodyStart = start + m[0].length
    let depth = 1
    let j = bodyStart
    while (j < css.length && depth > 0) {
      const ch = css[j]
      if (ch === '{') depth++
      else if (ch === '}') depth--
      j++
    }
    const body = css.slice(bodyStart, j - 1)
    result += expandLayerBlocks(body)
    i = j
  }
  return result
}

/** `@container (min-width: X) { ... }` → `@media (min-width: X) { ... }` */
function downgradeContainerQueries(css) {
  return css.replace(/@container\s*(\([^{]*\))\s*\{/g, '@media $1{')
}

/**
 * `@property --tw-x { syntax:"*"; inherits:false; initial-value:Y }` → `:root{--tw-x:Y}`
 *
 * 背景：Tailwind v4 用 @property 注册 --tw-* 自定义属性。@property 需 Chromium 85+，
 * 旧内核（如 Chrome 78）会整块丢弃，导致 --tw-border-style 等变量取不到值 →
 * border-style/box-shadow/transform 等工具类静默失效（卡片无边框无阴影）。
 * 降级为普通 :root 变量声明即可让旧内核拿到同样的初始值。
 * 没有 initial-value 的（如 --tw-gradient-position）无法降级，跳过——它们只在
 * 具体工具类里被显式赋值，不影响无该类元素的渲染。
 */
function downgradePropertyAtRules(css) {
  const decls = []
  const stripped = css.replace(
    /@property\s+(--[A-Za-z0-9_-]+)\s*\{([^}]*)\}/g,
    (_m, name, body) => {
      const init = /initial-value\s*:\s*([^;}]+)/.exec(body)
      if (init) decls.push(`${name}:${init[1].trim()}`)
      return ''
    },
  )
  if (!decls.length) return stripped
  return `:root{${decls.join(';')}}${stripped}`
}

export function stripModernCssLayers(css) {
  let out = removeLayerStatements(css)
  out = expandLayerBlocks(out)
  out = downgradeContainerQueries(out)
  out = downgradePropertyAtRules(out)
  return out
}

/**
 * Vite 插件：在 generateBundle 阶段改写 CSS 产物。
 * @returns {import('vite').Plugin}
 */
export function legacyCssCompat() {
  return {
    name: 'legacy-css-compat',
    apply: /** @type {'build'} */ ('build'),
    enforce: /** @type {'post'} */ ('post'),
    generateBundle(_options, bundle) {
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (!fileName.endsWith('.css')) continue
        if (chunk.type === 'asset' && typeof chunk.source === 'string') {
          chunk.source = stripModernCssLayers(chunk.source)
        }
      }
    },
  }
}
