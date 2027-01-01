<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type CSSProperties } from 'vue'
import cutoutLightImage from '@/static/login/314715-cutout.png'
import cutoutDarkImage from '@/static/login/228809-cutout.png'
import { resolved } from '@/themes/themeStore'
import { FESTIVE_META, isFestiveSkin } from '@/themes/festive'
import { isBirthdaySkin } from '@/themes/holidays'
import { createWallState, tickWall, type WallRotationState } from '@/themes/wallRotation'
import HolidayScene from '@/components/theme/HolidayScene.vue'
import HolidayAside from '@/components/theme/HolidayAside.vue'
import type { Layout } from '@/customization/types'

/**
 * 生日素材目录：`static/login/wall-opt/` 下所有缩略图自动纳入（含 `person/` 子目录）。
 * 缩略图由 `scripts/wall_thumbs.py` 从 `wall/` 原图生成（max 720px / 人像 1440px）：
 * 原图单张 3–23MB、最大 8192×6144，15 张一起解码会卡死切主题；缩略图总计 ~2MB。
 * - `wall-opt/person/` 下的图 → 左栏人像候选
 * - 其余图（含 person 目录）→ 背景候选；背景池会排除当前左栏人像
 * 往 `wall/` 或 `wall/person/` 丢图后，dev 插件会自动重建缩略图并刷新页面。
 */
const wallAssets = import.meta.glob('@/static/login/wall-opt/**/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const wallEntries = Object.entries(wallAssets).sort(([a], [b]) =>
  a.localeCompare(b, undefined, { numeric: true }),
)
const wallAllPhotos = wallEntries.map(([, url]) => url)
const wallPersonPhotos = wallEntries
  .filter(([path]) => path.includes('/wall-opt/person/'))
  .map(([, url]) => url)

const props = withDefaults(
  defineProps<{
    /** web = 两栏；mobile = 单栏 */
    variant?: 'web' | 'mobile'
    /** 定制化变量（--login-* 契约） */
    vars?: Record<string, string>
    /** 左侧背景图 URL */
    leftImage?: string
    /** 嵌入固定尺寸容器（预览机身）时改用容器高度 */
    contained?: boolean
    /** 平台布局：split / centered / minimal / fullscreen */
    layout?: Layout
    /** 平台页脚文案 */
    footer?: string
    /** 是否渲染页脚（原生端不展示 SSO 品牌信息时传 false） */
    showFooter?: boolean
    /** 手机端顶部图区（覆盖式卡片布局）；仅 variant="mobile" 时生效 */
    banner?: boolean
  }>(),
  {
    variant: 'web',
    vars: () => ({}),
    leftImage: '',
    contained: false,
    layout: 'split',
    footer: '',
    showFooter: true,
    banner: false,
  },
)

/** 背景形态：photo / gradient / solid，缺省 photo */
const backgroundMode = computed(() => resolved.value.backgroundMode ?? 'photo')

/**
 * 背景层：平台定制图 > 主题背景图（--login-bg-image）> 令牌网格兜底。
 * photo 模式下按主题给的照片走背景；gradient / solid 模式下不铺照片。
 */
const bgLayerStyleBase = computed<CSSProperties>(() => ({
  backgroundColor: 'var(--login-bg-color, var(--ds-color-bg))',
  backgroundImage:
    backgroundMode.value === 'photo'
      ? [
          'var(--login-bg-override, var(--login-bg-image, none))',
          'radial-gradient(1100px 520px at 12% -12%, var(--sso-glow-1, transparent), transparent 70%)',
          'linear-gradient(var(--sso-grid, transparent) 1px, transparent 1px)',
          'linear-gradient(90deg, var(--sso-grid, transparent) 1px, transparent 1px)',
        ].join(', ')
      : [
          'radial-gradient(1100px 520px at 12% -12%, var(--sso-glow-1, transparent), transparent 70%)',
          'radial-gradient(900px 480px at 92% 2%, var(--sso-glow-2, transparent), transparent 72%)',
          'linear-gradient(var(--sso-grid, transparent) 1px, transparent 1px)',
          'linear-gradient(90deg, var(--sso-grid, transparent) 1px, transparent 1px)',
        ].join(', '),
  backgroundSize:
    backgroundMode.value === 'photo'
      ? 'cover, 100% 100%, 44px 44px, 44px 44px'
      : '100% 100%, 100% 100%, 44px 44px, 44px 44px',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
  opacity: 'calc(var(--login-bg-opacity, 100) / 100)',
}))

const leftStyle = computed<CSSProperties>(() => {
  // 平台 v2 资产优先于 v1 传入的 prop；两者都缺省时按底色选内置透明抠图：
  // 浅色 = 314715-cutout.png，深色 = 228809-cutout.png（均由 scripts/cutout.py 去白底生成）。
  const custom = !!props.leftImage
  const dark = resolved.value.base === 'dark'
  const fallback = custom
    ? `url("${props.leftImage}")`
    : dark
      ? `url("${cutoutDarkImage}")`
      : `url("${cutoutLightImage}")`
  return {
    // 抠图模式下不再整体降透明度，人物原样显示；透明度只作用于背景层
    opacity: 'var(--login-left-opacity, var(--login-left-opacity-theme, 1))',
    backgroundImage: `var(--login-left-image, ${fallback})`,
    // 抠图留白已裁掉；用 contain 保证人物完整不被裁，底部对齐贴住下沿（深浅色一致）
    backgroundSize: 'contain',
    backgroundPosition: 'center bottom',
    backgroundRepeat: 'no-repeat',
  }
})

/** 移动端固定单栏，忽略桌面布局 */
const effectiveLayout = computed<Layout>(() =>
  props.variant === 'mobile' ? 'centered' : props.layout,
)
const isMinimal = computed(() => effectiveLayout.value === 'minimal')
const isFull = computed(() => effectiveLayout.value === 'fullscreen')

/**
 * 是否渲染左侧图区。
 * split 天然两栏；centered 也保留左图 —— 平台未配 leftImage 时后端会把 layout
 * 降级为 centered，若此时丢掉左图，从其它平台跳转登录会突然变成无图单栏。
 * minimal / fullscreen 明确无左图。
 */
const showAside = computed(() => {
  if (props.variant === 'mobile') return false
  if (isMinimal.value || isFull.value) return false
  return true
})

const wrapperClass = computed(() => {
  if (isFull.value) return 'max-w-none'
  if (isMinimal.value) return 'max-w-[22rem]'
  if (showAside.value) return 'max-w-[64rem]'
  return 'max-w-[26rem]'
})

/** banner 只在手机端单栏生效，桌面端忽略 */
const showBanner = computed(() => props.variant === 'mobile' && props.banner)

/**
 * banner 只负责顶部留白与卡片覆盖的定位，**不绘制背景图**。
 *
 * 背景由下面的全屏层统一绘制。banner 若再画一次同图，两层的 cover 基准不同
 * （banner 是 160px 高的窄条，全屏层是整个视口），交界处明显错位，看起来就是
 * 「两层背景」；键盘弹出时全屏层重算 cover 而 banner 固定高度不变，于是
 * 「一层不动、另一层缩小」。去掉 banner 的图，只留全屏层即可消除这两个现象。
 *
 * 高度在 components.css 的 .sso-login-banner 里（固定值 + clamp 兜底）。
 */
const bannerStyle = computed<CSSProperties>(() => ({}))

/**
 * 手机端背景层高度：锁成「见过的最大视口高度」，键盘弹出时不跟着缩。
 *
 * 为什么不能用 vh / dvh / lvh：安卓 adjustResize 会直接压矮 WebView 本身，
 * layout viewport、dvh、lvh 三者在 WebView 内都会跟着变小（实测 844 → 500），
 * 背景层一矮，cover 就重新裁切，视觉上就是「背景图缩小」。
 * 因此只能在键盘弹出前记下高度，之后只增不减：旋转到更高的视口会更新，
 * 键盘弹出造成的变小则被忽略。
 */
const lockedViewportHeight = ref(0)
const trackViewportHeight = () => {
  const height = window.innerHeight || document.documentElement.clientHeight || 0
  if (height > lockedViewportHeight.value) lockedViewportHeight.value = height
}
onMounted(() => {
  trackViewportHeight()
  window.addEventListener('resize', trackViewportHeight)
})
onUnmounted(() => window.removeEventListener('resize', trackViewportHeight))

/**
 * 外壳高度（手机端 banner 布局）：同样锁成「见过的最大视口高度」。
 *
 * 原先外壳用 CSS 类 sso-viewport-kb-safe（min-height: 100lvh），但本文件注释已写明
 * 「安卓 adjustResize 会压矮 WebView 本身，vh / dvh / lvh 在 WebView 内全部跟着变小」
 * —— lvh 并不免疫。键盘弹出后 WebView 从 844 压到 500，外壳却仍是 844，
 * 内容超出可视区 344px；反复切换输入框时滚动位置与布局不同步，
 * 表现为页面整体上翻、下方露出 WebView 背景（黑），滚出可视区的部分点不到。
 *
 * 与背景层共用 lockedViewportHeight，保证外壳与背景层高度一致、都不随键盘收缩。
 */
const shellStyle = computed<CSSProperties>(() => ({
  ...props.vars,
  ...(showBanner.value && !props.contained && lockedViewportHeight.value > 0
    ? { minHeight: `${lockedViewportHeight.value}px` }
    : {}),
}))

const bgLayerStyle = computed<CSSProperties>(() => ({
  ...bgLayerStyleBase.value,
  ...(showBanner.value && lockedViewportHeight.value > 0
    ? { height: `${lockedViewportHeight.value}px` }
    : {}),
}))

/**
 * 生日皮肤的照片墙背景：多张拍立得相片(大小不一、小角度旋转、互相叠放)。
 * 位置/旋转见 components.css 的 .sso-bday-wall 块；压暗层用 --sso-bday-dim。
 * 只有生日皮肤渲染此层；该皮肤下 --login-bg-image 已置 none，全屏层只留光晕与网格。
 */
const birthdaySkin = computed(() => isBirthdaySkin(resolved.value.skin))
const WALL_TILES = [
  'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8',
  'w9', 'w10', 'w11', 'w12', 'w13', 'w14', 'w15',
]
/** 墙位固定 15 个；图片来自 wallRotation 的随机状态机 */
const wallState = ref<WallRotationState | null>(null)
const wallPhotos = computed(() => wallState.value?.tiles ?? [])
const birthdayPortrait = computed(() => wallState.value?.left ?? '')

/** 轮换节拍：2026-12-11 用户要求 5 秒一拍（原 3 秒），每拍换 3 张墙位 + 1 张左栏 */
const WALL_TICK_MS = 5000
const WALL_BACKGROUND_BATCH = 3
let wallTimer: ReturnType<typeof setInterval> | undefined
let wallPreloaded = false

/** 首次进入生日皮肤时初始化随机墙位，并把全部缩略图预取到内存，避免轮换时闪白 */
function ensureWallState(): void {
  if (wallState.value || !wallAllPhotos.length) return
  wallState.value = createWallState(wallAllPhotos, wallPersonPhotos, WALL_TILES.length)
  if (wallPreloaded || typeof Image === 'undefined') return
  wallPreloaded = true
  for (const url of wallAllPhotos) {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
  }
}

function startWallRotation(): void {
  ensureWallState()
  if (wallTimer || !wallState.value) return
  wallTimer = setInterval(() => {
    if (!wallState.value || !birthdaySkin.value) return
    wallState.value = tickWall(wallState.value, Math.random, WALL_BACKGROUND_BATCH)
  }, WALL_TICK_MS)
}

function stopWallRotation(): void {
  if (!wallTimer) return
  clearInterval(wallTimer)
  wallTimer = undefined
}

/**
 * 照片墙首次进入生日皮肤后保持挂载（v-show 隐藏），避免来回切主题时反复销毁/重建
 * <img> 导致重新解码。缩略图本身已压到 720px，首次挂载成本可控。
 * 轮换定时器只在生日皮肤激活时运行，切走后暂停。
 */
const wallMounted = ref(false)
watch(
  birthdaySkin,
  (v) => {
    if (v) {
      wallMounted.value = true
      startWallRotation()
    } else {
      stopWallRotation()
    }
  },
  { immediate: true },
)
onUnmounted(stopWallRotation)

/** 生日皮肤的左栏改用 AI 生成人像整幅铺满（替代默认动漫抠图），其余皮肤走原 leftStyle */
const festiveSkin = computed(() => (isFestiveSkin(resolved.value.skin) ? resolved.value.skin : null))
const festiveTitle = computed(() => (festiveSkin.value ? FESTIVE_META[festiveSkin.value].mobileTitle : ''))

const asideStyle = computed<CSSProperties>(() => {
  if (festiveSkin.value) {
    // 节日皮肤：左栏由 HolidayAside 的竖幅插画整幅接管，不再铺默认抠图
    return { backgroundImage: 'none', opacity: '1' }
  }
  if (!birthdaySkin.value) return leftStyle.value
  // 生日皮肤左栏由 <img> 整幅覆盖（支持随机轮换淡入淡出），不铺默认抠图
  return {
    backgroundImage: 'none',
    opacity: '1',
  }
})

const mainClass = computed(() => [
  showAside.value
    ? 'grid-cols-1 @min-[45rem]:grid-cols-2'
    : 'grid-cols-1',
  isMinimal.value ? 'rounded-none border-0 bg-transparent shadow-none backdrop-blur-none' : '',
  isFull.value ? 'rounded-none border-0 shadow-none' : '',
  showBanner.value ? '-mt-5' : '',
  // 桌面端固定最小高度：登录/注册字段数不同（注册多手机号+邮箱），
  // 不锁高度会导致切换 tab 时卡片突然变大变小。
  showAside.value ? 'min-h-[31rem]' : '',
  // 半透明卡片背景只作用于非 minimal 布局（minimal 保持透明）
  isMinimal.value ? '' : 'sso-login-card',
])

const showTicket = computed(
  () => props.variant === 'web' && showAside.value && !isMinimal.value && !birthdaySkin.value,
)

const sectionClass = computed(() => {
  // 桌面双栏：表单内容整体在右栏上下居中（2026-12-09 用户要求），
  // 手机端单栏保持原顶部对齐。
  const centerClass = props.variant === 'web' && showAside.value ? 'justify-center' : ''
  // 右栏玻璃只铺在内容区：左栏（aside）保持照片原样、零模糊。
  // minimal 布局刻意保持无表面，沿用旧行为。
  const paneClass = isMinimal.value ? '' : 'sso-login-pane'
  // 移动端单栏：用 vw 而非 cqi —— 旧内核（Chromium < 105）不支持容器查询单位，
  // 含 cqi 的 clamp() 会整条失效导致 padding 归零、卡片贴边。
  // sso-section-pad-mobile：旧内核（不支持 clamp()）的固定 rem 兜底。
  if (props.variant === 'mobile') {
    return `${paneClass} sso-section-pad-mobile px-[clamp(1.25rem,6vw,1.75rem)] py-[clamp(1.5rem,5vw,2rem)]`
  }
  const pad = isMinimal.value ? 'p-[clamp(1rem,3cqi,2rem)]' : 'p-[clamp(1.5rem,4cqi,3.5rem)]'
  return `${paneClass} ${centerClass} ${pad}`.trim()
})

/** 与 sectionClass 的 padding 同源，供票券四周装饰（天气/竖排/时钟）定位留白区 */
const sectionPadStyle = computed<CSSProperties>(() => {
  if (props.variant === 'mobile') {
    return {
      '--sso-section-pad-y': 'clamp(1.5rem,5vw,2rem)',
      '--sso-section-pad-x': 'clamp(1.25rem,6vw,1.75rem)',
    } as CSSProperties
  }
  const pad = isMinimal.value ? 'clamp(1rem,3cqi,2rem)' : 'clamp(1.5rem,4cqi,3.5rem)'
  return { '--sso-section-pad-y': pad, '--sso-section-pad-x': pad } as CSSProperties
})

/** 移动端外层留白：卡片两侧保持 20px 呼吸感；banner 时贴边满宽 */
const shellPaddingClass = computed(() => {
  if (showBanner.value) return 'p-0'
  if (isFull.value) return 'p-0'
  if (props.variant === 'mobile') return 'sso-shell-pad-mobile p-[clamp(1.25rem,5vw,1.5rem)]'
  return 'p-[clamp(1rem,4vw,3rem)]'
})

// 项目未引入 preflight，全局没有 box-sizing:border-box；外壳带 padding + min-height:100vh
// 时内容高会超出视口（100vh + 上下 padding），显式声明 border-box 修正。
const shellBoxClass = 'box-border'
</script>

<template>
  <div
    class="relative flex flex-col overflow-x-hidden bg-[var(--ds-color-bg)] text-[var(--ds-color-text)]"
    :class="[contained ? 'h-full min-h-0 overflow-y-auto' : (showBanner ? 'sso-viewport-kb-safe' : 'sso-viewport-min'), { 'sso-shell-banner': showBanner }, shellBoxClass, shellPaddingClass]"
    :style="shellStyle"
  >
    <!-- photo / solid：图片层（含主题默认图兜底）；gradient：网格光晕
         用 fixed 而非 absolute：软键盘弹出会缩小外壳高度，absolute 会跟着缩，
         表现为背景图向上收起。fixed 相对视口，不受外壳高度影响。
         手机端的高度由 bgLayerStyle 锁成最大视口高度（见 lockedViewportHeight）。 -->
    <div
      v-if="backgroundMode !== 'gradient'"
      class="pointer-events-none fixed inset-0"
      aria-hidden="true"
      :style="bgLayerStyle"
    />
    <div v-else class="sso-backdrop" aria-hidden="true" />

    <!-- 节日皮肤：国潮插画场景层（旭日/满月/窗花等），背景照片已置 none -->
    <HolidayScene v-if="festiveSkin" :skin="festiveSkin" :contained="contained" />

    <!-- 生日皮肤：照片墙背景层（相片布局见 components.css）。
         首次进入后保持挂载，切走时仅隐藏，避免重复解码图片。 -->
    <div
      v-if="wallMounted && wallPhotos.length"
      v-show="birthdaySkin"
      class="sso-bday-wall"
      aria-hidden="true"
    >
      <em v-for="(cls, i) in WALL_TILES" :key="cls" :class="cls">
        <Transition name="sso-bday-tile-fade" appear>
          <img :key="wallPhotos[i]" :src="wallPhotos[i]" alt="" decoding="async" />
        </Transition>
      </em>
      <i class="sso-bday-wall__dim" />
    </div>

    <!-- 手机端顶部图区：只占位（卡片负 margin 覆盖其下缘），背景由上面的全屏层绘制 -->
    <div
      v-if="showBanner"
      data-testid="login-banner"
      class="sso-login-banner relative z-0 w-full shrink-0"
      :style="bannerStyle"
      aria-hidden="true"
    >
      <div v-if="birthdaySkin" class="sso-bday-banner-script">Happy Birthday</div>
      <div v-if="festiveSkin" class="sso-fest-banner-title">{{ festiveTitle }}</div>
    </div>

    <!-- 页面级品牌：固定在视口左上角，与右上角主题入口对称；
         不再放进左栏，避免遮挡左侧图片。 -->
    <div class="sso-shell-brand">
      <slot name="brand">
        <span class="sso-shell-brand__mark" aria-hidden="true">
          <svg viewBox="0 0 16 16"><path d="M2.5 13V8.5a5.5 5.5 0 0 1 11 0V13"/><path d="M8 13V8.5"/></svg>
        </span>
        <span class="sso-shell-brand__text">
          <strong>统一身份认证</strong>
          <small>一次登录 · 全站通行</small>
        </span>
      </slot>
    </div>

    <div class="absolute right-[clamp(1rem,4vw,3rem)] top-[clamp(1rem,4vw,3rem)] z-[2]">
      <slot name="theme" />
    </div>

    <div
      class="relative z-[1] flex w-full flex-1"
      :class="showBanner
        ? 'flex-col px-[clamp(1.25rem,5vw,1.5rem)] pb-[clamp(1.25rem,5vw,1.5rem)]'
        : 'items-center justify-center'"
    >
      <div
        class="w-full [container-type:inline-size]"
        :class="wrapperClass"
      >
        <main
          data-testid="login-card"
          class="grid w-full overflow-hidden rounded-[var(--ds-radius-xl)] border border-[var(--ds-color-border)] shadow-[var(--ds-shadow-md)]"
          :class="mainClass"
        >
          <aside
            v-if="showAside"
            class="sso-login-aside relative hidden bg-cover bg-center @min-[45rem]:block"
            :style="asideStyle"
          >
            <HolidayAside v-if="festiveSkin" :skin="festiveSkin" />
            <Transition name="sso-bday-portrait-fade" appear>
              <img
                v-if="birthdaySkin && birthdayPortrait"
                :key="birthdayPortrait"
                class="sso-bday-portrait"
                :src="birthdayPortrait"
                alt=""
                decoding="async"
              />
            </Transition>
            <slot name="aside" />
            <div v-if="birthdaySkin" class="sso-bday-aside-script" aria-hidden="true">Happy Birthday</div>
          </aside>
          <section
            class="relative flex min-w-0 flex-col gap-[var(--ds-space-5)]"
            :class="sectionClass"
            :style="sectionPadStyle"
          >
            <!-- 桌面右栏：参考生日票券，给登录表单再包一层票券玻璃 -->
            <div v-if="showTicket" class="sso-login-ticket" :class="{ 'sso-festive-ticket': festiveSkin }">
              <template v-if="festiveSkin">
                <span class="sso-fest-corner is-tl" aria-hidden="true" />
                <span class="sso-fest-corner is-tr" aria-hidden="true" />
                <span class="sso-fest-corner is-bl" aria-hidden="true" />
                <span class="sso-fest-corner is-br" aria-hidden="true" />
              </template>
              <slot />
            </div>
            <slot v-else />
          </section>
        </main>
      </div>
    </div>

    <footer
      v-if="showFooter && (footer || $slots.footer)"
      class="relative z-[1] shrink-0 py-3 text-center text-xs text-[var(--ds-color-text-muted)]"
    >
      <slot name="footer">{{ footer }}</slot>
    </footer>
  </div>
</template>

<style scoped>
/* 左图区：抠图模式。人物图本身是透明 PNG，这里不再整栏降透明度。
 * 2026-12-09：左栏白底 10% → 16% → 22% → 28% → 35%，逐步降低透明度；不加 blur。 */
.sso-login-aside {
  background-color: rgba(255, 255, 255, 0.35);
}

:root[data-theme="dark"] .sso-login-aside {
  background-color: rgba(12, 20, 36, 0.24);
}

/* 页面级品牌：视口左上角，胶囊底保证压在照片上也读得清 */
.sso-shell-brand {
  position: absolute;
  left: clamp(1rem, 4vw, 3rem);
  top: clamp(1rem, 4vw, 3rem);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px 8px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ds-color-surface) 82%, transparent);
  backdrop-filter: blur(10px);
  color: var(--ds-color-text);
  box-shadow: var(--ds-shadow-sm);
}

.sso-shell-brand__mark {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  background: var(--ds-color-text);
  color: var(--ds-color-surface);
}

.sso-shell-brand__mark svg {
  width: 14px;
  height: 14px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.sso-shell-brand__text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.sso-shell-brand__text strong {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.sso-shell-brand__text small {
  margin-top: 1px;
  font-size: 11px;
  color: var(--ds-color-text-muted);
  white-space: nowrap;
}

/* 手机端：品牌条占一行，给卡片让出顶部空间 */
@media (max-width: 719px) {
  .sso-shell-brand {
    left: 1rem;
    top: 1rem;
    padding: 6px 12px 6px 8px;
  }

  .sso-shell-brand__text small {
    display: none;
  }
}
</style>
