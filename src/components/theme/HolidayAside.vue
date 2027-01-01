<script setup lang="ts">
import { computed } from 'vue'
import midAutumnRabbit from '@/static/login/mid-autumn-rabbit.png'
import { FESTIVE_META, type FestiveSkin } from '@/themes/festive'

const props = defineProps<{ skin: FestiveSkin }>()
const meta = computed(() => FESTIVE_META[props.skin])
</script>

<template>
  <div class="sso-fest-aside" :class="skin" aria-hidden="true">
    <!-- 国庆：五星 + 锦绣山河 + 飘带 -->
    <svg v-if="skin === 'national-day'" class="sso-fest-aside__art" viewBox="0 0 600 780" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sso-fest-aside-sky-n" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--sso-fest-aside-1)" />
          <stop offset="1" stop-color="var(--sso-fest-aside-2)" />
        </linearGradient>
        <radialGradient id="sso-fest-aside-glow-n" cx=".5" cy=".42" r=".5">
          <stop offset="0" stop-color="var(--sso-fest-aside-glow-core)" />
          <stop offset=".55" stop-color="var(--sso-fest-aside-glow-core)" stop-opacity=".38" />
          <stop offset="1" stop-color="var(--sso-fest-aside-glow-core)" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="600" height="780" fill="url(#sso-fest-aside-sky-n)" />
      <circle cx="300" cy="360" r="250" fill="url(#sso-fest-aside-glow-n)" />
      <g opacity=".92" transform="translate(120 90) scale(2.2)">
        <!-- 国旗五星比例：30×20 单位，大星 (5,5) R=3，小星 (10,2)(12,4)(12,7)(10,9) r=1；
             每颗小星一角尖正对大星中心，旋转角 -121 / -98.1 / -74.1 / -51.3 度 -->
        <g fill="var(--sso-fest-star)" stroke="var(--sso-fest-star-line)" vector-effect="non-scaling-stroke">
          <g transform="translate(50 50) scale(30)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" stroke-width="1" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(100 20) scale(10) rotate(-121)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" stroke-width="1" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(120 40) scale(10) rotate(-98.1)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" stroke-width="1" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(120 70) scale(10) rotate(-74.1)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" stroke-width="1" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(100 90) scale(10) rotate(-51.3)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" stroke-width="1" vector-effect="non-scaling-stroke" />
          </g>
        </g>
      </g>
      <path class="sso-fest-aside__hill is-far" fill="var(--sso-fest-gold)" fill-opacity=".08" d="M-20 660 C 70 604 150 560 230 596 C 330 520 410 566 500 542 C 560 528 610 548 620 556 L620 800 L-20 800 Z" />
      <path class="sso-fest-aside__hill-line is-far" fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".5" stroke-width="1.4" d="M-20 660 C 70 604 150 560 230 596 C 330 520 410 566 500 542 C 560 528 610 548 620 556" />
      <path class="sso-fest-aside__hill is-near" fill="var(--sso-fest-aside-2)" fill-opacity=".62" d="M-20 716 C 90 672 180 640 280 674 C 380 706 450 632 540 660 C 580 672 610 668 620 664 L620 800 L-20 800 Z" />
      <path class="sso-fest-aside__hill-line is-near" fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".34" stroke-width="1.2" d="M-20 716 C 90 672 180 640 280 674 C 380 706 450 632 540 660 C 580 672 610 668 620 664" />
      <path class="sso-fest-aside__sash" d="M-30 520 C 130 470, 250 610, 420 540 S 590 470, 650 520" fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".35" stroke-width="18" stroke-linecap="round" />
      <g class="sso-fest-aside__spark" stroke="var(--sso-fest-gold-soft)" fill="none" stroke-opacity=".6" stroke-width="1">
        <path d="M420 104 V136 M420 224 V256 M356 180 H388 M452 180 H484 M375 135 L397 157 M443 203 L465 225 M465 135 L443 157 M397 203 L375 225" />
        <circle cx="420" cy="104" r="2.2" fill="var(--sso-fest-gold-soft)" stroke="none" />
      </g>
    </svg>

    <!-- 中秋：明月 + 云海 + 玉兔 -->
    <svg v-else-if="skin === 'mid-autumn'" class="sso-fest-aside__art" viewBox="0 0 600 780" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sso-fest-aside-sky-m" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--sso-fest-aside-1)" />
          <stop offset="1" stop-color="var(--sso-fest-aside-2)" />
        </linearGradient>
        <radialGradient id="sso-fest-aside-moon-m" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#fff9df" />
          <stop offset=".58" stop-color="var(--sso-fest-moon-core)" />
          <stop offset="1" stop-color="color-mix(in srgb, var(--sso-fest-moon-core) 30%, transparent)" />
        </radialGradient>
      </defs>
      <rect width="600" height="780" fill="url(#sso-fest-aside-sky-m)" />
      <circle cx="300" cy="212" r="150" fill="url(#sso-fest-aside-moon-m)" opacity=".42" />
      <circle cx="300" cy="212" r="126" fill="url(#sso-fest-aside-moon-m)" />
      <!-- 金线月轮：国潮插画的轮廓感，也让柔边月盘与夜空分开 -->
      <circle cx="300" cy="212" r="126" fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".32" stroke-width="1.4" />
      <!-- 月海斑点：深色夜底下暗斑易读作发霉点，压到 .045（2026-12-11 三调） -->
      <g fill="rgba(140,105,52,.045)">
        <circle cx="262" cy="180" r="17" /><circle cx="330" cy="152" r="10" /><circle cx="348" cy="238" r="22" /><circle cx="274" cy="252" r="9" /><circle cx="308" cy="206" r="6" />
      </g>
      <g fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".45" stroke-width="1.2">
        <path d="M-40 330 C 120 290, 220 360, 380 314 S 560 286, 650 324" />
        <path d="M-40 352 C 120 312, 220 382, 380 336 S 560 308, 650 346" stroke-opacity=".22" />
        <path d="M-30 586 C 130 538, 260 624, 430 566 S 590 544, 660 578" />
        <path d="M-30 608 C 130 560, 260 646, 430 588 S 590 566, 660 600" stroke-opacity=".2" />
      </g>
      <!-- 中秋玉兔：透明底位图素材（Q 版白兔捧月饼 + 金线云座）。
           2026-12-11 按用户要求由手绘 SVG 换成现成插画，放在同一 viewBox 内，
           随左栏 wxMidYMid slice 等比缩放；x/y/w/h 按 887×1075 原图比例放置。 -->
      <image
        :href="midAutumnRabbit"
        :xlink:href="midAutumnRabbit"
        x="176.25"
        y="350"
        width="247.5"
        height="300"
        preserveAspectRatio="xMidYMid meet"
      />
    </svg>

    <!-- 春节：窗花 + 灯笼 + 梅枝 -->
    <svg v-else class="sso-fest-aside__art" viewBox="0 0 600 780" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sso-fest-aside-sky-s" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--sso-fest-aside-1)" />
          <stop offset="1" stop-color="var(--sso-fest-aside-2)" />
        </linearGradient>
        <radialGradient id="sso-fest-aside-glow-s" cx=".5" cy=".38" r=".55">
          <stop offset="0" stop-color="var(--sso-fest-gold-soft)" stop-opacity=".38" />
          <stop offset="1" stop-color="var(--sso-fest-gold)" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="sso-fest-aside-lantern-body" cx=".38" cy=".3" r=".82">
          <stop offset="0" stop-color="var(--sso-fest-lantern-hi)" />
          <stop offset=".58" stop-color="var(--sso-fest-lantern)" />
          <stop offset="1" stop-color="var(--sso-fest-lantern-dark)" />
        </radialGradient>
        <linearGradient id="sso-fest-aside-lantern-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#8a5c18" />
          <stop offset=".25" stop-color="var(--sso-fest-gold-soft)" />
          <stop offset=".5" stop-color="var(--sso-fest-gold)" />
          <stop offset=".75" stop-color="var(--sso-fest-gold-soft)" />
          <stop offset="1" stop-color="#8a5c18" />
        </linearGradient>
      </defs>
      <rect width="600" height="780" fill="url(#sso-fest-aside-sky-s)" />
      <circle cx="300" cy="300" r="270" fill="url(#sso-fest-aside-glow-s)" />
      <g transform="translate(300, 330)" fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".52">
        <g stroke-width="1.4">
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(0)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(30)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(60)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(90)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(120)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(150)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(180)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(210)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(240)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(270)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(300)" />
          <path d="M0,-205 C 40,-168 48,-118 0,-84 C -48,-118 -40,-168 0,-205 Z" transform="rotate(330)" />
        </g>
        <circle r="86" stroke-width="1" /><circle r="52" stroke-width=".8" />
        <circle r="150" stroke-width=".6" stroke-opacity=".3" />
        <text class="sso-fest-aside__fu" x="0" y="42" text-anchor="middle">福</text>
      </g>
      <g>
        <line x1="300" y1="0" x2="300" y2="24" stroke="var(--sso-fest-gold-soft)" stroke-width="1.4" />
        <circle cx="300" cy="27" r="4.4" fill="url(#sso-fest-aside-lantern-gold)" />
        <path d="M287 32 H313 L317 40 H283 Z" fill="url(#sso-fest-aside-lantern-gold)" />
        <rect x="278" y="40" width="44" height="7" rx="3.5" fill="url(#sso-fest-aside-lantern-gold)" />
        <rect x="284" y="47" width="32" height="9" rx="4" fill="url(#sso-fest-aside-lantern-gold)" />
        <ellipse cx="300" cy="112" rx="46" ry="44" fill="url(#sso-fest-aside-lantern-body)" stroke="var(--sso-fest-gold)" stroke-width="1.5" />
        <g fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".55" stroke-width=".9">
          <path d="M300 68 V156" />
          <path d="M283 71 C 291 94, 291 130, 283 153" />
          <path d="M317 71 C 309 94, 309 130, 317 153" />
          <path d="M268 76 C 280 99, 280 126, 268 149" />
          <path d="M332 76 C 320 99, 320 126, 332 149" />
          <path d="M255 94 C 278 103, 322 103, 345 94" />
          <path d="M253 112 C 277 121, 323 121, 347 112" />
          <path d="M256 130 C 279 138, 321 138, 344 130" />
        </g>
        <!-- 如意云肩：与场景层灯笼同款，压在绢面上缘 -->
        <path d="M264 74 C 270 65 276 62 282 66 C 286 59 293 58 297 64 C 299 58 301 58 303 64 C 307 58 314 59 318 66 C 324 62 330 65 336 74 C 322 70 310 75 300 75 C 290 75 278 70 264 74 Z" fill="url(#sso-fest-aside-lantern-gold)" opacity=".95" />
        <text class="sso-fest-lantern-char" x="300" y="126" font-size="34">福</text>
        <rect x="284" y="154" width="32" height="9" rx="4" fill="url(#sso-fest-aside-lantern-gold)" />
        <rect x="278" y="163" width="44" height="7" rx="3.5" fill="url(#sso-fest-aside-lantern-gold)" />
        <path d="M287 170 H313 L317 178 H283 Z" fill="url(#sso-fest-aside-lantern-gold)" />
        <circle cx="300" cy="182" r="4.4" fill="var(--sso-fest-gold)" />
        <g fill="none" stroke="var(--sso-fest-gold)" stroke-width="1.3" stroke-linecap="round">
          <path d="M300 186 C 297 197, 293 204, 289 212" />
          <path d="M300 186 C 299 198, 298 207, 296 218" />
          <path d="M300 186 V219" />
          <path d="M300 186 C 301 198, 302 207, 304 218" />
          <path d="M300 186 C 303 197, 307 204, 311 212" />
        </g>
        <g fill="var(--sso-fest-gold)">
          <circle cx="289" cy="215" r="2" /><circle cx="296" cy="221" r="2" /><circle cx="300" cy="222" r="2.1" /><circle cx="304" cy="221" r="2" /><circle cx="311" cy="215" r="2" />
        </g>
      </g>
      <g transform="translate(60, 640)" fill="none" stroke="var(--sso-fest-gold)" stroke-width="2" opacity=".75">
        <path d="M0 120 C 60 64, 130 40, 220 -6" />
        <g fill="var(--sso-fest-gold-soft)" stroke="none">
          <ellipse cx="48" cy="66" rx="17" ry="6" transform="rotate(-42 48 66)" />
          <ellipse cx="112" cy="40" rx="16" ry="6" transform="rotate(-24 112 40)" />
          <ellipse cx="176" cy="14" rx="14" ry="5" transform="rotate(-18 176 14)" />
        </g>
        <g fill="var(--sso-fest-gold-soft)" stroke="var(--sso-fest-gold)" stroke-width=".6">
          <circle cx="70" cy="48" r="4" /><circle cx="77" cy="45" r="4" /><circle cx="65" cy="43" r="4" /><circle cx="72" cy="39" r="4" />
          <circle cx="70" cy="48" r="1.6" fill="var(--sso-fest-lantern)" stroke="none" />
          <circle cx="140" cy="22" r="3.6" /><circle cx="146" cy="19" r="3.6" /><circle cx="136" cy="17" r="3.6" /><circle cx="142" cy="14" r="3.6" />
        </g>
      </g>
      <path fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".4" stroke-width="14" d="M-20 730 C 120 690, 260 750, 420 706 S 600 686, 660 712" />
      <g fill="none" stroke="var(--sso-fest-gold-soft)" stroke-width="1.4" opacity=".55">
        <circle cx="492" cy="636" r="26" />
        <rect x="482" y="626" width="20" height="20" rx="2" />
        <circle cx="540" cy="696" r="19" />
        <rect x="533" y="689" width="14" height="14" rx="2" />
      </g>
    </svg>

    <div class="sso-fest-aside__frame" />
    <div class="sso-fest-aside__title">{{ meta.asideTitle }}</div>
    <div class="sso-fest-aside__sub">{{ meta.asideSub }}</div>
    <div class="sso-fest-aside__seal">{{ meta.seal }}</div>
  </div>
</template>
