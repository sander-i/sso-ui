<script setup lang="ts">
import type { FestiveSkin } from '@/themes/festive'

withDefaults(
  defineProps<{
    skin: FestiveSkin
    /** 嵌入固定尺寸容器（预览机身）时改为绝对定位，避免盖住外层头部 */
    contained?: boolean
  }>(),
  { contained: false },
)
</script>

<template>
  <div class="sso-fest-scene" :class="[skin, { 'is-contained': contained }]" aria-hidden="true">
    <!-- 国庆：旭日 + 山峦 + 五星 + 飘带 -->
    <template v-if="skin === 'national-day'">
      <div class="sso-fest-sun" />

      <!-- 山峦：2026-12-11 二改，折线锯齿换成正弦式圆缓丘陵，远→近三档 -->
      <svg class="sso-fest-mountain" viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice">
        <path fill="var(--sso-fest-mountain-1)" opacity=".55" d="M0 318 C 90 296 150 306 230 282 C 310 258 380 292 470 278 C 560 264 630 292 720 280 C 810 268 880 296 970 282 C 1060 268 1130 296 1220 284 C 1310 272 1380 292 1440 280 L1440 520 L0 520 Z" />
        <path fill="var(--sso-fest-mountain-2)" opacity=".62" d="M0 382 C 110 352 200 372 300 350 C 400 328 500 366 600 352 C 700 338 800 372 900 358 C 1000 344 1100 376 1200 362 C 1300 348 1380 368 1440 356 L1440 520 L0 520 Z" />
        <path fill="var(--sso-fest-mountain-3)" opacity=".72" d="M0 452 C 140 420 260 448 380 428 C 500 408 620 446 740 432 C 860 418 980 450 1100 436 C 1220 422 1340 446 1440 432 L1440 520 L0 520 Z" />
        <path fill="none" stroke="var(--sso-fest-gold)" stroke-opacity=".5" stroke-width="1.2" d="M0 382 C 110 352 200 372 300 350 C 400 328 500 366 600 352 C 700 338 800 372 900 358 C 1000 344 1100 376 1200 362 C 1300 348 1380 368 1440 356" />
      </svg>

      <!-- 五星严格按 GB 12982 国旗制法：30×20 单位系；大星中心 (5,5) R=3，
           小星中心 (10,2)(12,4)(12,7)(10,9) r=1；每颗小星一角尖正对大星中心，
           旋转角按 atan2 反解：-121 / -98.1 / -74.1 / -51.3 度。坐标系放大 10 倍后即 300×200 旗面左上五星区。 -->
      <svg class="sso-fest-stars" viewBox="0 0 150 110">
        <g fill="var(--sso-fest-star)" stroke="var(--sso-fest-star-line)" stroke-width="1.2" vector-effect="non-scaling-stroke">
          <g transform="translate(50 50) scale(30)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(100 20) scale(10) rotate(-121)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(120 40) scale(10) rotate(-98.1)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(120 70) scale(10) rotate(-74.1)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" vector-effect="non-scaling-stroke" />
          </g>
          <g transform="translate(100 90) scale(10) rotate(-51.3)">
            <polygon points="0,-1 0.2245,-0.309 0.951,-0.309 0.363,0.118 0.5878,0.809 0,0.382 -0.5878,0.809 -0.363,0.118 -0.951,-0.309 -0.2245,-0.309" vector-effect="non-scaling-stroke" />
          </g>
        </g>
      </svg>

      <svg class="sso-fest-ribbon" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <path d="M-40 640 C 240 560, 420 780, 700 690 S 1120 540, 1480 640" fill="none" stroke="var(--sso-fest-ribbon)" stroke-opacity=".30" stroke-width="26" stroke-linecap="round" />
        <path d="M-40 640 C 240 560, 420 780, 700 690 S 1120 540, 1480 640" fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" />
        <path d="M-30 700 C 260 620, 470 840, 760 742 S 1180 600, 1470 700" fill="none" stroke="var(--sso-fest-gold)" stroke-opacity=".22" stroke-width="14" stroke-linecap="round" />
      </svg>

      <svg class="sso-fest-firework is-a" viewBox="0 0 240 240">
        <g class="sso-fest-twinkle" stroke="var(--sso-fest-gold)" fill="none" stroke-width="1.1">
          <circle cx="120" cy="120" r="8" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <path d="M120 34 V68 M120 172 V206 M34 120 H68 M172 120 H206 M59 59 L83 83 M157 157 L181 181 M181 59 L157 83 M83 157 L59 181" />
          <circle cx="120" cy="34" r="3" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="206" cy="120" r="3" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="59" cy="59" r="2.4" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="181" cy="181" r="2.4" fill="var(--sso-fest-gold-soft)" stroke="none" />
        </g>
      </svg>
      <svg class="sso-fest-firework is-b" viewBox="0 0 240 240">
        <g class="sso-fest-twinkle" stroke="var(--sso-fest-gold)" fill="none" stroke-width="1">
          <path d="M120 52 V78 M120 162 V188 M52 120 H78 M162 120 H188 M72 72 L90 90 M150 150 L168 168 M168 72 L150 90 M90 150 L72 168" />
          <circle cx="120" cy="52" r="2" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="188" cy="120" r="2" fill="var(--sso-fest-gold-soft)" stroke="none" />
        </g>
      </svg>
    </template>

    <!-- 中秋：满月 + 云海 + 玉兔 + 桂枝 -->
    <template v-else-if="skin === 'mid-autumn'">
      <div class="sso-fest-moon" />

      <svg class="sso-fest-clouds" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <g fill="var(--sso-fest-cloud)" stroke="var(--sso-fest-gold)" stroke-opacity=".34" stroke-width="1.2">
          <path fill-opacity=".34" d="M-60 286 C 150 226, 300 330, 520 268 S 880 190, 1160 262 S 1390 232, 1500 268 L1500 330 C 1330 296, 1200 330, 1020 316 S 520 400, 300 340 S 60 316, -60 344 Z" />
          <path fill-opacity=".2" d="M-60 338 C 150 278, 300 382, 520 320 S 880 242, 1160 314 S 1390 284, 1500 320 L1500 362 C 1330 328, 1200 362, 1020 348 S 520 432, 300 372 S 60 348, -60 376 Z" />
        </g>
        <g fill="var(--sso-fest-cloud)" fill-opacity=".3" stroke="var(--sso-fest-gold)" stroke-opacity=".2" stroke-width="1">
          <path d="M-60 690 C 180 620, 360 740, 600 674 S 980 600, 1220 672 S 1400 640, 1500 676 L1500 740 C 1320 704, 1120 748, 900 722 S 340 790, 140 738 S 20 716, -60 748 Z" />
        </g>
        <g stroke="var(--sso-fest-gold)" stroke-opacity=".4" fill="none" stroke-width="1">
          <path d="M-40 268 c 22 -14 52 6 34 28 c -14 18 -44 4 -34 -28" />
          <path d="M1480 268 c -22 -14 -52 6 -34 28 c 14 18 44 4 34 -28" />
          <path d="M-40 744 c 22 -14 52 6 34 28 c -14 18 -44 4 -34 -28" stroke-opacity=".24" />
          <path d="M1480 744 c -22 -14 -52 6 -34 28 c 14 18 44 4 34 -28" stroke-opacity=".24" />
        </g>
      </svg>

      <svg class="sso-fest-osmanthus" viewBox="0 0 420 340">
        <g transform="translate(400, 40) rotate(18)" fill="none" stroke="var(--sso-fest-gold)" stroke-width="2" opacity=".82">
          <path d="M0 0 C -40 70, -90 108, -180 136" />
          <g fill="var(--sso-fest-gold-soft)" stroke="none">
            <ellipse cx="-18" cy="36" rx="17" ry="6" transform="rotate(-64 -18 36)" />
            <ellipse cx="-52" cy="68" rx="17" ry="6" transform="rotate(-52 -52 68)" />
            <ellipse cx="-88" cy="94" rx="16" ry="6" transform="rotate(-40 -88 94)" />
            <ellipse cx="-126" cy="116" rx="15" ry="5" transform="rotate(-30 -126 116)" />
            <ellipse cx="-10" cy="28" rx="14" ry="5" transform="rotate(56 -10 28)" />
            <ellipse cx="-66" cy="80" rx="14" ry="5" transform="rotate(38 -66 80)" />
          </g>
          <g fill="var(--sso-fest-gold-soft)" stroke="var(--sso-fest-gold)" stroke-width=".6">
            <circle cx="-28" cy="52" r="4" /><circle cx="-20" cy="56" r="4" /><circle cx="-34" cy="58" r="4" /><circle cx="-24" cy="62" r="4" />
            <circle cx="-76" cy="98" r="4" /><circle cx="-68" cy="102" r="4" /><circle cx="-82" cy="104" r="4" /><circle cx="-72" cy="108" r="4" />
            <circle cx="-110" cy="122" r="3.6" /><circle cx="-103" cy="125" r="3.6" /><circle cx="-115" cy="127" r="3.6" /><circle cx="-107" cy="131" r="3.6" />
          </g>
        </g>
      </svg>

      <svg class="sso-fest-petals" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <g fill="var(--sso-fest-gold-soft)" opacity=".8">
          <rect class="sso-fest-petal" x="240" y="-20" width="7" height="11" rx="3" transform="rotate(24 243 -14)" style="animation-delay:-1s;animation-duration:13s" />
          <rect class="sso-fest-petal" x="380" y="-40" width="6" height="9" rx="3" transform="rotate(-18 383 -35)" style="animation-delay:-4s;animation-duration:16s" />
          <rect class="sso-fest-petal" x="720" y="-30" width="8" height="12" rx="3" transform="rotate(34 724 -24)" style="animation-delay:-7s;animation-duration:15s" />
          <rect class="sso-fest-petal" x="980" y="-50" width="6" height="10" rx="3" transform="rotate(-28 983 -45)" style="animation-delay:-2.5s;animation-duration:17s" />
          <rect class="sso-fest-petal" x="1240" y="-20" width="7" height="11" rx="3" transform="rotate(18 1243 -14)" style="animation-delay:-9s;animation-duration:14s" />
          <rect class="sso-fest-petal" x="560" y="-60" width="5" height="8" rx="2.5" transform="rotate(-40 562 -56)" style="animation-delay:-11s;animation-duration:19s" />
          <rect class="sso-fest-petal" x="1120" y="-10" width="6" height="9" rx="3" transform="rotate(12 1123 -5)" style="animation-delay:-5s;animation-duration:18s" />
        </g>
      </svg>
    </template>

    <!-- 春节：灯笼 + 梅花 + 红绸 + 金云（场景层窗花整块被卡片遮住，已并入左栏竖幅） -->
    <template v-else>
      <svg class="sso-fest-lanterns" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="sso-fest-lantern-body" cx=".38" cy=".3" r=".82">
            <stop offset="0" stop-color="var(--sso-fest-lantern-hi)" />
            <stop offset=".58" stop-color="var(--sso-fest-lantern)" />
            <stop offset="1" stop-color="var(--sso-fest-lantern-dark)" />
          </radialGradient>
          <linearGradient id="sso-fest-lantern-gold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#8a5c18" />
            <stop offset=".24" stop-color="var(--sso-fest-gold-soft)" />
            <stop offset=".52" stop-color="var(--sso-fest-gold)" />
            <stop offset=".78" stop-color="var(--sso-fest-gold-soft)" />
            <stop offset="1" stop-color="#8a5c18" />
          </linearGradient>
          <radialGradient id="sso-fest-lantern-glow">
            <stop offset="0" stop-color="var(--sso-fest-lantern-glow)" />
            <stop offset="1" stop-color="var(--sso-fest-lantern-glow)" stop-opacity="0" />
          </radialGradient>
          <clipPath id="sso-fest-lantern-clip">
            <ellipse cx="0" cy="116" rx="62" ry="60" />
          </clipPath>
          <!-- 宫灯：吊绳 + 如意云肩 + 圆润朱红绢面 + 金线经纬 + 长流苏
               2026-12-11 二次重绘：灯笼体由瘦长椭圆改为更圆的南瓜形，盖板加宽、
               顶部补如意云肩，流苏加长，整体从「红气球」变成有层次的宫灯。 -->
          <g id="sso-fest-lantern-sprite">
            <circle cx="0" cy="116" r="120" fill="url(#sso-fest-lantern-glow)" opacity=".6" />
            <path d="M0 -92 V24" stroke="var(--sso-fest-gold-soft)" stroke-width="1.6" />
            <circle cx="0" cy="26" r="5" fill="url(#sso-fest-lantern-gold)" />
            <path d="M-18 31 H18 L23 40 H-23 Z" fill="url(#sso-fest-lantern-gold)" />
            <rect x="-34" y="40" width="68" height="9" rx="4.5" fill="url(#sso-fest-lantern-gold)" />
            <rect x="-27" y="49" width="54" height="11" rx="4.5" fill="url(#sso-fest-lantern-gold)" />
            <ellipse cx="0" cy="116" rx="62" ry="60" fill="url(#sso-fest-lantern-body)" stroke="var(--sso-fest-gold)" stroke-width="1.9" />
            <g clip-path="url(#sso-fest-lantern-clip)" fill="none" stroke="var(--sso-fest-gold-soft)">
              <path d="M0 54 V178" stroke-width="1.1" opacity=".55" />
              <path d="M-23 58 C -11 86, -11 148, -23 174" opacity=".45" />
              <path d="M23 58 C 11 86, 11 148, 23 174" opacity=".45" />
              <path d="M-44 64 C -25 92, -25 142, -44 168" opacity=".38" />
              <path d="M44 64 C 25 92, 25 142, 44 168" opacity=".38" />
              <path d="M-60 88 C -30 100, 30 100, 60 88" stroke-width="1" opacity=".7" />
              <path d="M-62 116 C -30 128, 30 128, 62 116" stroke-width="1" opacity=".7" />
              <path d="M-58 144 C -28 155, 28 155, 58 144" stroke-width="1" opacity=".7" />
            </g>
            <!-- 如意云肩压在绢面上缘，形成一圈金色花瓣边 -->
            <path d="M-54 82 C -46 71 -38 67 -30 71 C -24 62 -15 60 -9 67 C -3 58 3 58 9 67 C 15 60 24 62 30 71 C 38 67 46 71 54 82 C 36 77 18 83 0 83 C -18 83 -36 77 -54 82 Z" fill="url(#sso-fest-lantern-gold)" opacity=".95" />
            <text class="sso-fest-lantern-char" x="0" y="134" font-size="48">福</text>
            <rect x="-27" y="174" width="54" height="11" rx="4.5" fill="url(#sso-fest-lantern-gold)" />
            <rect x="-34" y="185" width="68" height="9" rx="4.5" fill="url(#sso-fest-lantern-gold)" />
            <path d="M-23 194 H23 L18 203 H-18 Z" fill="url(#sso-fest-lantern-gold)" />
            <circle cx="0" cy="208" r="5.5" fill="var(--sso-fest-gold)" />
            <g fill="none" stroke="var(--sso-fest-gold)" stroke-width="1.5" stroke-linecap="round">
              <path d="M0 213 C -4 229, -10 240, -17 251" />
              <path d="M0 213 C -2 231, -4 245, -6 259" />
              <path d="M0 213 V261" />
              <path d="M0 213 C 2 231, 4 245, 6 259" />
              <path d="M0 213 C 4 229, 10 240, 17 251" />
            </g>
            <g fill="var(--sso-fest-gold)">
              <circle cx="-17" cy="255" r="2.4" /><circle cx="-6" cy="263" r="2.4" /><circle cx="0" cy="265" r="2.5" /><circle cx="6" cy="263" r="2.4" /><circle cx="17" cy="255" r="2.4" />
            </g>
          </g>
        </defs>
        <g class="sso-fest-lantern-group is-left">
          <use href="#sso-fest-lantern-sprite" transform="translate(142 78) scale(.92)" />
        </g>
        <g class="sso-fest-lantern-group is-right">
          <use href="#sso-fest-lantern-sprite" transform="translate(1282 66) scale(.92)" />
        </g>
      </svg>

      <svg class="sso-fest-firework is-c" viewBox="0 0 240 240">
        <g class="sso-fest-twinkle" stroke="var(--sso-fest-gold)" fill="none" stroke-width="1.1">
          <circle cx="120" cy="120" r="7" fill="var(--sso-fest-lantern)" stroke="none" />
          <path d="M120 34 V68 M120 172 V206 M34 120 H68 M172 120 H206 M59 59 L83 83 M157 157 L181 181 M181 59 L157 83 M83 157 L59 181" />
          <circle cx="120" cy="34" r="3" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="206" cy="120" r="3" fill="var(--sso-fest-lantern)" stroke="none" />
          <circle cx="59" cy="59" r="2.4" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="181" cy="181" r="2.4" fill="var(--sso-fest-lantern)" stroke="none" />
        </g>
      </svg>
      <svg class="sso-fest-firework is-d" viewBox="0 0 240 240">
        <g class="sso-fest-twinkle" stroke="var(--sso-fest-gold)" fill="none" stroke-width="1">
          <path d="M120 52 V78 M120 162 V188 M52 120 H78 M162 120 H188 M72 72 L90 90 M150 150 L168 168 M168 72 L150 90 M90 150 L72 168" />
          <circle cx="120" cy="52" r="2" fill="var(--sso-fest-gold-soft)" stroke="none" />
          <circle cx="188" cy="120" r="2" fill="var(--sso-fest-lantern)" stroke="none" />
        </g>
      </svg>

      <svg class="sso-fest-plum" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="var(--sso-fest-gold)" stroke-opacity=".7" stroke-width="3">
          <path d="M980 -30 C 1030 80, 1080 96, 1160 90 C 1240 84, 1300 30, 1340 -20" />
          <path d="M1080 96 C 1096 140, 1080 176, 1040 206" />
        </g>
        <g fill="var(--sso-fest-gold-soft)" stroke="var(--sso-fest-gold)" stroke-width="1">
          <circle cx="1006" cy="52" r="5" /><circle cx="1016" cy="44" r="5" /><circle cx="1026" cy="52" r="5" /><circle cx="1021" cy="64" r="5" /><circle cx="1009" cy="66" r="5" />
          <circle cx="1078" cy="128" r="4.4" /><circle cx="1087" cy="121" r="4.4" /><circle cx="1096" cy="128" r="4.4" /><circle cx="1092" cy="139" r="4.4" /><circle cx="1081" cy="140" r="4.4" />
          <circle cx="1266" cy="34" r="4.4" /><circle cx="1275" cy="27" r="4.4" /><circle cx="1284" cy="34" r="4.4" /><circle cx="1280" cy="45" r="4.4" /><circle cx="1269" cy="46" r="4.4" />
        </g>
        <g transform="translate(60, 780)" fill="none" stroke="var(--sso-fest-gold)" stroke-opacity=".6" stroke-width="2.4">
          <path d="M0 60 C 60 20, 130 10, 210 -10" />
          <g fill="var(--sso-fest-gold-soft)" stroke="var(--sso-fest-gold)" stroke-width="1">
            <circle cx="58" cy="42" r="4" /><circle cx="67" cy="35" r="4" /><circle cx="76" cy="42" r="4" /><circle cx="72" cy="53" r="4" /><circle cx="61" cy="54" r="4" />
            <circle cx="146" cy="12" r="3.6" /><circle cx="154" cy="5" r="3.6" /><circle cx="162" cy="12" r="3.6" /><circle cx="158" cy="23" r="3.6" /><circle cx="148" cy="24" r="3.6" />
          </g>
        </g>
        <!-- 底部红绸与金云：把年味落到画面下半部，红绸压在整屏底色上 -->
        <path fill="var(--sso-fest-spring-panel)" fill-opacity=".48" d="M-60 812 C 130 744, 300 830, 540 766 S 920 682, 1200 772 S 1420 742, 1500 776 L1500 940 L-60 940 Z" />
        <path fill="none" stroke="var(--sso-fest-gold)" stroke-opacity=".6" stroke-width="2" d="M-60 812 C 130 744, 300 830, 540 766 S 920 682, 1200 772 S 1420 742, 1500 776" />
        <path fill="var(--sso-fest-spring-panel)" fill-opacity=".32" d="M-60 856 C 160 800, 340 872, 560 816 S 940 742, 1220 824 S 1420 800, 1500 830 L1500 940 L-60 940 Z" />
        <path fill="none" stroke="var(--sso-fest-gold-soft)" stroke-opacity=".34" stroke-width="16" d="M-40 760 C 140 700, 300 790, 520 730 S 900 650, 1180 730 S 1400 700, 1480 730" />
      </svg>

      <!-- 金红纸屑：春节氛围的持续动效，不遮挡卡片中心 -->
      <svg class="sso-fest-confetti" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <g fill="var(--sso-fest-gold-soft)" opacity=".9">
          <rect class="sso-fest-confetti-bit" x="150" y="-24" width="7" height="12" rx="2" transform="rotate(28 153 -18)" style="animation-delay:-1s;animation-duration:11s" />
          <rect class="sso-fest-confetti-bit" x="320" y="-60" width="6" height="10" rx="2" transform="rotate(-24 323 -55)" style="animation-delay:-4s;animation-duration:14s" />
          <rect class="sso-fest-confetti-bit" x="520" y="-30" width="8" height="13" rx="2" transform="rotate(42 524 -24)" style="animation-delay:-7s;animation-duration:12s" />
          <rect class="sso-fest-confetti-bit" x="760" y="-50" width="6" height="10" rx="2" transform="rotate(-16 763 -45)" style="animation-delay:-2s;animation-duration:15s" />
          <rect class="sso-fest-confetti-bit" x="1010" y="-22" width="7" height="11" rx="2" transform="rotate(30 1013 -16)" style="animation-delay:-8s;animation-duration:13s" />
          <rect class="sso-fest-confetti-bit" x="1230" y="-56" width="6" height="9" rx="2" transform="rotate(-32 1233 -51)" style="animation-delay:-5s;animation-duration:16s" />
          <circle class="sso-fest-confetti-bit" cx="430" cy="-40" r="4" style="animation-delay:-6s;animation-duration:14s" />
          <circle class="sso-fest-confetti-bit" cx="880" cy="-20" r="3.6" style="animation-delay:-9s;animation-duration:12s" />
          <rect class="sso-fest-confetti-bit" x="40" y="-52" width="7" height="11" rx="2" transform="rotate(-38 43 -47)" style="animation-delay:-3.5s;animation-duration:15s" />
          <rect class="sso-fest-confetti-bit" x="380" y="-14" width="6" height="10" rx="2" transform="rotate(22 383 -9)" style="animation-delay:-6.8s;animation-duration:12.8s" />
          <rect class="sso-fest-confetti-bit" x="860" y="-66" width="8" height="12" rx="2" transform="rotate(-14 863 -60)" style="animation-delay:-10.5s;animation-duration:16.5s" />
          <rect class="sso-fest-confetti-bit" x="1290" y="-30" width="6" height="10" rx="2" transform="rotate(32 1293 -25)" style="animation-delay:-5.2s;animation-duration:13.2s" />
          <circle class="sso-fest-confetti-bit" cx="560" cy="-70" r="3.4" style="animation-delay:-11.4s;animation-duration:15.4s" />
          <circle class="sso-fest-confetti-bit" cx="1400" cy="-48" r="3.8" style="animation-delay:-1.4s;animation-duration:14.6s" />
        </g>
        <g fill="var(--sso-fest-lantern)" opacity=".8">
          <rect class="sso-fest-confetti-bit" x="240" y="-70" width="6" height="9" rx="2" transform="rotate(18 243 -65)" style="animation-delay:-10s;animation-duration:15s" />
          <rect class="sso-fest-confetti-bit" x="640" y="-16" width="7" height="11" rx="2" transform="rotate(-42 643 -11)" style="animation-delay:-3s;animation-duration:13s" />
          <rect class="sso-fest-confetti-bit" x="1120" y="-44" width="6" height="10" rx="2" transform="rotate(24 1123 -39)" style="animation-delay:-11s;animation-duration:17s" />
          <rect class="sso-fest-confetti-bit" x="90" y="-36" width="7" height="12" rx="2" transform="rotate(-30 93 -31)" style="animation-delay:-6.5s;animation-duration:14s" />
          <rect class="sso-fest-confetti-bit" x="470" y="-28" width="6" height="9" rx="2" transform="rotate(36 473 -23)" style="animation-delay:-9.5s;animation-duration:12.5s" />
          <rect class="sso-fest-confetti-bit" x="960" y="-64" width="7" height="11" rx="2" transform="rotate(-20 963 -59)" style="animation-delay:-4.5s;animation-duration:16s" />
          <rect class="sso-fest-confetti-bit" x="1350" y="-20" width="6" height="9" rx="2" transform="rotate(40 1353 -15)" style="animation-delay:-12.5s;animation-duration:13.5s" />
          <circle class="sso-fest-confetti-bit" cx="300" cy="-18" r="3.2" style="animation-delay:-7s;animation-duration:16s" />
          <circle class="sso-fest-confetti-bit" cx="700" cy="-58" r="4" style="animation-delay:-12s;animation-duration:14s" />
          <circle class="sso-fest-confetti-bit" cx="1180" cy="-34" r="3.4" style="animation-delay:-2.2s;animation-duration:15.5s" />
        </g>
      </svg>

      <!-- 顶部横批：春节的核心年味符号，卡片上方居中的红底金字 -->
      <div class="sso-fest-scroll">恭贺新禧</div>

      <div class="sso-fest-couplet is-left" aria-hidden="true">岁岁平安日</div>
      <div class="sso-fest-couplet is-right" aria-hidden="true">年年如意春</div>
    </template>

    <div class="sso-fest-scene__veil" />
  </div>
</template>
