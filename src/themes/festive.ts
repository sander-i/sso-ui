// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

export type FestiveSkin = 'national-day' | 'mid-autumn' | 'spring-festival'

export const FESTIVE_SKINS: FestiveSkin[] = ['national-day', 'mid-autumn', 'spring-festival']

export interface FestiveMeta {
  /** 票券抬头左侧印章字 */
  seal: string
  /** 印章配色：red = accent 底，gold = 金色底 */
  sealTone: 'red' | 'gold'
  /** 票券右上角标签 */
  tag: string
  /** 抬头下的副文案 */
  sub: string
  /** 按钮下方的祝福 */
  wish: string
  /** 左栏竖排主标题 */
  asideTitle: string
  /** 左栏竖排副题 */
  asideSub: string
  /** 手机端 banner 标题 */
  mobileTitle: string
}

export const FESTIVE_META: Record<FestiveSkin, FestiveMeta> = {
  'national-day': {
    seal: '庆',
    sealTone: 'red',
    tag: '盛世华诞',
    sub: '锦绣山河 · 国泰民安',
    wish: '愿山河无恙 · 国泰民安',
    asideTitle: '盛世华诞',
    asideSub: '锦绣山河 · 国泰民安',
    mobileTitle: '盛世华诞',
  },
  'mid-autumn': {
    seal: '月',
    sealTone: 'gold',
    tag: '花好月圆',
    sub: '月满人间 · 共此团圆',
    wish: '桂香满庭 · 月圆人圆',
    asideTitle: '花好月圆',
    asideSub: '桂香满庭 · 月圆人圆',
    mobileTitle: '花好月圆',
  },
  'spring-festival': {
    seal: '春',
    sealTone: 'red',
    tag: '新春大吉',
    sub: '岁岁平安 · 年年如意',
    wish: '恭贺新禧 · 阖家安康',
    asideTitle: '新春大吉',
    asideSub: '岁岁平安 · 年年如意',
    mobileTitle: '新春大吉',
  },
}

export function isFestiveSkin(skin: string | undefined): skin is FestiveSkin {
  return !!skin && (FESTIVE_SKINS as string[]).includes(skin)
}
