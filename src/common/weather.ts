// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 生日票券的天气数据源。
 *
 * 走 Open-Meteo 免费接口（无需 API key、支持跨域），只取当前温度与 WMO 天气代码。
 * 定位优先用浏览器 Geolocation；被拒绝/超时/不支持时回落到内置默认坐标（上海），
 * 保证登录页在任何环境下都能显示一条天气祝福，不会因为拿不到定位而空着。
 *
 * 失败一律静默：返回 null，调用方据此不渲染天气行。
 */

export interface WeatherNow {
  /** WMO weather code（0 晴 / 1-3 多云 / 45,48 雾 / 5x 雨 / 6x 雪 / 95+ 雷暴） */
  code: number
  /** 摄氏温度，已四舍五入 */
  temp: number
  /** 天气分组，供文案与图标使用 */
  kind: WeatherKind
  /** 定位到的城市名（用于悬停提示，便于核对定位是否准确） */
  city: string
  /** 定位来源：浏览器精确定位 / IP 粗定位 / 内置兜底 */
  source: 'geo' | 'ip' | 'fallback'
}

export type WeatherKind = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm'

/** 定位失败时的兜底坐标（上海） */
const FALLBACK = { lat: 31.2304, lon: 121.4737, city: '上海（兜底）' }

/** WMO 代码 → 分组 */
export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'clear'
  if (code >= 1 && code <= 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 67) return 'rain'
  if (code >= 71 && code <= 77) return 'snow'
  if (code >= 80 && code <= 82) return 'rain'
  if (code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return 'cloudy'
}

/** 分组 → 天气图标 */
export const WEATHER_ICON: Record<WeatherKind, string> = {
  clear: '☀️',
  cloudy: '⛅',
  fog: '🌫️',
  rain: '🌧️',
  snow: '❄️',
  storm: '⛈️',
}

/**
 * 天气祝福语。
 * 「上」用于票券上方居中一行；「左」「右」分别竖排在票券两侧。
 */
export const WEATHER_WISH: Record<WeatherKind, { up: string; left: string; right: string }> = {
  clear: {
    up: '今日晴好，恰如你的生日',
    left: '晴空万里',
    right: '岁岁常欢愉',
  },
  cloudy: {
    up: '云淡风轻，愿你自在',
    left: '执着于理想',
    right: '纯粹于当下',
  },
  fog: {
    up: '雾里看花，愿你拨云见日',
    left: '拨雾见光',
    right: '前路明朗',
  },
  rain: {
    up: '细雨润心，愿你被温柔以待',
    left: '雨落生花',
    right: '岁岁安然',
  },
  snow: {
    up: '瑞雪纷飞，为你添一岁新景',
    left: '瑞雪兆丰',
    right: '清欢不减',
  },
  storm: {
    up: '风雨有声，愿你无畏向前',
    left: '风雨同行',
    right: '终见彩虹',
  },
}

function geolocate(): Promise<{ lat: number; lon: number } | null> {
  return new Promise(resolve => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null)
      return
    }
    let settled = false
    const done = (v: { lat: number; lon: number } | null) => {
      if (settled) return
      settled = true
      resolve(v)
    }
    // 定位慢时不要让登录页等太久：3 秒无结果直接走 IP 定位
    const timer = setTimeout(() => done(null), 3000)
    navigator.geolocation.getCurrentPosition(
      pos => {
        clearTimeout(timer)
        done({ lat: pos.coords.latitude, lon: pos.coords.longitude })
      },
      () => {
        clearTimeout(timer)
        done(null)
      },
      { timeout: 3000, maximumAge: 10 * 60 * 1000 },
    )
  })
}

/**
 * IP 粗定位：拿城市名 + 坐标。
 * 浏览器 Geolocation 需要 HTTPS 且要用户授权，内网 http 部署或用户拒绝时必然失败；
 * 此前失败会静默回落到固定上海坐标，表现为「温度对不上」。这里用 IP 定位补上，
 * 并把城市名带回去，悬停即可核对定位是否正确。
 */
async function locateByIp(): Promise<{ lat: number; lon: number; city: string } | null> {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5000)
    let data: { city?: string; region?: string; loc?: string; country?: string }
    try {
      const res = await fetch('https://ipinfo.io/json', { signal: ctrl.signal })
      if (!res.ok) return null
      data = await res.json()
    } finally {
      clearTimeout(timer)
    }
    const loc = (data.loc || '').split(',')
    const lat = Number(loc[0])
    const lon = Number(loc[1])
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    const city = [data.country === 'CN' ? '' : data.country, data.city || data.region]
      .filter(Boolean)
      .join(' · ')
    return { lat, lon, city: city || '未知城市' }
  } catch {
    return null
  }
}

/** 取当前天气；任何失败都返回 null（调用方不渲染） */
export async function fetchWeatherNow(): Promise<WeatherNow | null> {
  try {
    // 定位优先级：浏览器精确定位 → IP 粗定位 → 内置兜底
    let lat: number
    let lon: number
    let city: string
    let source: WeatherNow['source']

    const geo = await geolocate()
    if (geo) {
      lat = geo.lat
      lon = geo.lon
      city = '设备定位'
      source = 'geo'
    } else {
      const ip = await locateByIp()
      if (ip) {
        lat = ip.lat
        lon = ip.lon
        city = ip.city
        source = 'ip'
      } else {
        lat = FALLBACK.lat
        lon = FALLBACK.lon
        city = FALLBACK.city
        source = 'fallback'
      }
    }

    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=' +
      lat.toFixed(4) +
      '&longitude=' +
      lon.toFixed(4) +
      '&current=temperature_2m,weather_code'
    // AbortSignal.timeout 不在 ES2020 lib 里，用 AbortController + 定时器保证老内核也能中断
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 6000)
    let data: { current?: { temperature_2m?: number; weather_code?: number } }
    try {
      const res = await fetch(url, { signal: ctrl.signal })
      if (!res.ok) return null
      data = await res.json()
    } finally {
      clearTimeout(timer)
    }
    const code = data.current?.weather_code
    const temp = data.current?.temperature_2m
    if (typeof code !== 'number' || typeof temp !== 'number') return null
    return { code, temp: Math.round(temp), kind: weatherKind(code), city, source }
  } catch {
    return null
  }
}
