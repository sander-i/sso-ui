// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

/**
 * 生日照片墙的随机轮换状态机。
 *
 * 规则（2026-12-10 用户定稿）：
 * - 背景从 `/wall` 下全部缩略图里随机取，排除当前左栏人像；固定显示 15 个墙位。
 * - 背景维护一个随机队列：每秒从队列随机抽一张，替换一个随机墙位；被抽中的图移出队列。
 * - 抽中时队列只剩 1 张：抽走它并替换后，把「当前未展示且非左栏」的其它图重新装回队列。
 * - 左栏人像只从 `/wall/person` 取，队列/抽取/补队列逻辑与背景一致。
 * - 左栏换人时，如果新头像正在某个墙位展示，该墙位立即换掉，保证同一张图不会同时出现在左右。
 *
 * 这里只做纯状态计算，方便单测；定时器与 DOM 更新在 LoginShell。
 */

export type Rng = () => number

export interface WallRotationState {
  /** 全部可用缩略图（含 person 目录） */
  all: string[]
  /** 左栏可用人像（person 目录） */
  persons: string[]
  /** 当前 15 个墙位 */
  tiles: string[]
  /** 当前左栏人像 */
  left: string
  /** 背景候选队列：永不含 left 或 tiles */
  bgQueue: string[]
  /** 左栏候选队列：永不含 left */
  personQueue: string[]
  /** 本节拍刚换下、仍在淡出的背景图；左栏选择与补队列必须避开 */
  retired?: string[]
}

function unique(items: string[]): string[] {
  return Array.from(new Set(items.filter(Boolean)))
}

function randomIndex(length: number, rng: Rng): number {
  if (length <= 0) return -1
  return Math.min(length - 1, Math.floor(rng() * length))
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1, rng)
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

/** 从队列随机取一张并原地移除 */
function takeRandom<T>(queue: T[], rng: Rng): T | undefined {
  const idx = randomIndex(queue.length, rng)
  if (idx < 0) return undefined
  return queue.splice(idx, 1)[0]
}

/** 背景补队列：当前未展示、且不是左栏人像的其它图片 */
function refillBackground(
  all: string[],
  left: string,
  tiles: string[],
  rng: Rng,
  extraExcluded: string[] = [],
): string[] {
  const shown = new Set<string>([left, ...tiles, ...extraExcluded])
  return shuffle(all.filter(url => !shown.has(url)), rng)
}

/** 队列自检：剔除当前左栏、当前墙位、淡出中的旧图与重复项 */
function normalizeQueue(
  queue: string[],
  left: string,
  tiles: string[],
  extraExcluded: string[] = [],
): string[] {
  const shown = new Set<string>([left, ...tiles, ...extraExcluded])
  return Array.from(new Set(queue)).filter(url => !shown.has(url))
}

/** 人像补队列：除当前左栏、当前墙位与淡出中的旧图外的其它人像 */
function refillPersons(
  persons: string[],
  left: string,
  tiles: string[],
  rng: Rng,
  extraExcluded: string[] = [],
): string[] {
  const shown = new Set<string>([left, ...tiles, ...extraExcluded])
  return shuffle(persons.filter(url => !shown.has(url)), rng)
}

/**
 * 初始化：先把人像随机选一张作为左栏，再从剩余全部图里随机铺 15 个墙位，
 * 其余的图进入背景随机队列。等价于「所有图片先进随机队列，再抽墙位」。
 */
export function createWallState(
  allPhotos: string[],
  personPhotos: string[],
  tileCount = 15,
  rng: Rng = Math.random,
): WallRotationState {
  const all = unique(allPhotos)
  const persons = unique(personPhotos).filter(url => all.includes(url))
  const left = persons.length
    ? persons[randomIndex(persons.length, rng)]
    : (all[randomIndex(all.length, rng)] ?? '')

  const eligible = all.filter(url => url !== left)
  const ordered = shuffle(eligible, rng)
  const tiles = Array.from({ length: Math.max(0, tileCount) }, (_, i) => {
    if (!ordered.length) return ''
    return ordered[i % ordered.length]
  }).filter(Boolean)

  const bgQueue = shuffle(eligible.filter(url => !tiles.includes(url)), rng)
  const personQueue = refillPersons(persons, left, tiles, rng)

  return { all, persons, tiles, left, bgQueue, personQueue }
}

/**
 * 背景轮换一个节拍：随机抽 count 张候选图，同时替换 count 个不重复的随机墙位。
 * 每一次抽取都遵守：抽中即移除；抽中时队列只剩 1 张 → 抽走替换后补回全部非当前图。
 * 目标墙位在本节拍内不重复，候选图也不会命中任何当前墙位或左栏。
 */
export function tickBackground(
  state: WallRotationState,
  rng: Rng = Math.random,
  count = 1,
): WallRotationState {
  if (!state.tiles.length || !state.all.length) return state

  const tiles = state.tiles.slice()
  let queue = normalizeQueue(state.bgQueue, state.left, tiles)
  const targetCount = Math.min(Math.max(1, count), tiles.length)
  const tileIndices = shuffle(tiles.map((_, i) => i), rng).slice(0, targetCount)
  // 本节拍刚换下的旧图仍在淡出；补队列时先排除，避免同一张图在淡出期被换到别的墙位
  const retired: string[] = []

  for (const tileIndex of tileIndices) {
    if (!queue.length) queue = refillBackground(state.all, state.left, tiles, rng, retired)
    if (!queue.length) break

    const isLastDraw = queue.length === 1
    const picked = takeRandom(queue, rng)
    if (!picked) break

    const previous = tiles[tileIndex]
    tiles[tileIndex] = picked
    if (previous) retired.push(previous)

    // 抽中时队列只剩这一张：抽走并替换后，把非当前图片重新装回队列
    if (isLastDraw) queue = refillBackground(state.all, state.left, tiles, rng, retired)
  }

  return {
    ...state,
    tiles,
    bgQueue: queue,
    // 背景可能抽中了左栏候选队列里的某张人像；把它从人像队列剔除，保持队列排他
    personQueue: normalizeQueue(state.personQueue, state.left, tiles, retired),
    retired,
  }
}

/**
 * 左栏轮换一个节拍：随机抽一张人像，替换左栏。
 * 如果新头像正在某个墙位展示，立即从背景队列取一张替掉该墙位，避免左右重复。
 */
export function tickLeft(state: WallRotationState, rng: Rng = Math.random): WallRotationState {
  if (!state.persons.length || state.persons.length < 2) return state

  const retired = state.retired ?? []
  let queue = normalizeQueue(state.personQueue, state.left, state.tiles, retired)
  if (!queue.length) queue = refillPersons(state.persons, state.left, state.tiles, rng, retired)
  // 全部人像都在墙上/淡出中时没有安全候选；退化为允许选墙上的人像，随后由撞墙位逻辑替换掉
  if (!queue.length) {
    queue = shuffle(state.persons.filter(url => url !== state.left && !retired.includes(url)), rng)
  }
  // 仍无安全头像：本拍不换左栏，避免与淡出中的背景图撞图
  if (!queue.length) return { ...state, personQueue: [], retired: [] }

  const isLastDraw = queue.length === 1
  const nextLeft = takeRandom(queue, rng)
  if (!nextLeft) return { ...state, personQueue: queue, retired: [] }

  const tiles = state.tiles.slice()
  let bgQueue = normalizeQueue(state.bgQueue, nextLeft, tiles, retired)

  // 新左栏头像如果已在墙上，换掉那个墙位
  const duplicateAt = tiles.indexOf(nextLeft)
  if (duplicateAt >= 0) {
    // 旧左栏/淡出中的旧图补位时排除，避免淡出期与背景同图
    if (!bgQueue.length) {
      bgQueue = refillBackground(state.all, nextLeft, tiles, rng, [state.left, ...retired])
    }
    const replacement = takeRandom(bgQueue, rng)
    if (replacement) tiles[duplicateAt] = replacement
  }

  if (isLastDraw) queue = refillPersons(state.persons, nextLeft, tiles, rng, retired)

  return {
    ...state,
    left: nextLeft,
    tiles,
    bgQueue,
    // 撞墙位换上的背景图若同时在人像队列里，必须同步剔除
    personQueue: normalizeQueue(queue, nextLeft, tiles, retired),
    retired: [],
  }
}

/**
 * 一个完整节拍：先轮换 3 张背景，再换左栏。
 * 顺序固定为「背景在前、左栏在后」：刚退位的旧左栏在本次节拍不会被抽回背景，
 * 避免左栏 0.32s 淡出过渡期间与背景同时展示同一张图。
 */
export function tickWall(
  state: WallRotationState,
  rng: Rng = Math.random,
  backgroundCount = 3,
): WallRotationState {
  return tickLeft(tickBackground(state, rng, backgroundCount), rng)
}
