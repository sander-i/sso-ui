import assert from 'node:assert/strict'
import {
  createWallState,
  tickBackground,
  tickLeft,
  tickWall,
  type Rng,
  type WallRotationState,
} from '../../src/themes/wallRotation'

/** 可复现的线性同余随机数，避免测试依赖 Math.random */
function seedRng(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

const ALL = [
  ...Array.from({ length: 8 }, (_, i) => `person/p${i + 1}.jpg`),
  ...Array.from({ length: 16 }, (_, i) => `wall/w${i + 1}.jpg`),
]
const PERSONS = ALL.slice(0, 8)
const TILE_COUNT = 15

let pass = 0
function check(name: string, fn: () => void): void {
  fn()
  pass++
  console.log('PASS', name)
}

function invariants(state: WallRotationState, tileCount = TILE_COUNT): void {
  assert.equal(state.tiles.length, tileCount, `墙位数量固定 ${tileCount}`)
  assert.equal(new Set(state.tiles).size, state.tiles.length, '墙位不得重复')
  assert.ok(state.persons.includes(state.left), '左栏必须来自 person 目录')
  assert.ok(!state.tiles.includes(state.left), '左栏不得出现在墙位')
  assert.equal(new Set(state.bgQueue).size, state.bgQueue.length, '背景队列不得重复')
  assert.equal(new Set(state.personQueue).size, state.personQueue.length, '人像队列不得重复')
  for (const url of state.bgQueue) {
    assert.ok(url !== state.left, '背景队列不得含当前左栏')
    assert.ok(!state.tiles.includes(url), '背景队列不得含当前墙位')
  }
  assert.ok(!state.personQueue.includes(state.left), '人像队列不得含当前左栏')
  for (const url of state.personQueue) {
    assert.ok(!state.tiles.includes(url), '人像队列不得含当前墙位')
  }
}

check('初始化：左栏随机来自 person，15 个墙位随机且不重复，左栏不重复出现', () => {
  const state = createWallState(ALL, PERSONS, TILE_COUNT, seedRng(42))
  invariants(state)
  assert.equal(state.bgQueue.length, ALL.length - 1 - TILE_COUNT)
  const personsOnTiles = state.tiles.filter(url => PERSONS.includes(url)).length
  assert.equal(state.personQueue.length, PERSONS.length - 1 - personsOnTiles)
})

check('连续 300 个节拍：墙位无重复、左栏不进入墙位、队列始终排他', () => {
  let state = createWallState(ALL, PERSONS, TILE_COUNT, seedRng(7))
  const rng = seedRng(99)
  for (let i = 0; i < 300; i++) {
    state = tickWall(state, rng)
    invariants(state)
    assert.ok(state.bgQueue.length <= ALL.length - 1 - TILE_COUNT, `背景队列不应超过非展示数量（tick ${i}）`)
  }
})

check('背景抽到队列最后 1 张：抽走并替换后，补回非当前图（刚换下的图延后一拍）', () => {
  const all = ['p1.jpg', 'p2.jpg', 'a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg']
  const persons = ['p1.jpg', 'p2.jpg']
  const base = createWallState(all, persons, 3, seedRng(1))
  const state: WallRotationState = {
    ...base,
    left: 'p1.jpg',
    tiles: ['a.jpg', 'b.jpg', 'c.jpg'],
    bgQueue: ['d.jpg'],
  }
  const before = state.tiles.slice()
  const next = tickBackground(state, seedRng(2), 1)
  assert.equal(next.bgQueue.length, 2, '抽到唯一候选后应补回非当前图，但排除刚换下的旧图')
  const changed = next.tiles.filter((url, i) => url !== before[i])
  assert.equal(changed.length, 1, '一个节拍只换一个墙位')
  assert.equal(changed[0], 'd.jpg')
  const retired = before.find(url => !next.tiles.includes(url))
  assert.ok(retired && !next.bgQueue.includes(retired), '刚换下的旧图延迟一拍再回队列')
  invariants(next, 3)
})

check('人像队列最后 1 张：抽走换人后，补回除当前头像/墙位外的全部人像', () => {
  const persons = ['p1.jpg', 'p2.jpg', 'p3.jpg']
  const all = [...persons, 'a.jpg', 'b.jpg', 'c.jpg', 'd.jpg']
  const base = createWallState(all, persons, 2, seedRng(3))
  const state = {
    ...base,
    left: 'p1.jpg',
    tiles: ['a.jpg', 'b.jpg'],
    bgQueue: ['c.jpg', 'd.jpg'],
    personQueue: ['p2.jpg'],
  }
  const next = tickLeft(state, seedRng(4))
  assert.equal(next.personQueue.length, 2, '抽到唯一候选后应补回其它人像')
  assert.ok(!next.personQueue.includes(next.left))
  assert.ok(!next.personQueue.includes('a.jpg'))
  assert.ok(!next.personQueue.includes('b.jpg'))
  invariants(next, 2)
})

check('全部人像都在墙上：退化为撞墙位换人，换后左右仍不重复', () => {
  const state: WallRotationState = {
    all: ['p1.jpg', 'p2.jpg', 'a.jpg', 'b.jpg'],
    persons: ['p1.jpg', 'p2.jpg'],
    left: 'p1.jpg',
    tiles: ['p2.jpg', 'a.jpg'],
    bgQueue: ['b.jpg'],
    personQueue: [],
  }
  const next = tickLeft(state, seedRng(5))
  assert.equal(next.left, 'p2.jpg')
  assert.ok(!next.tiles.includes('p2.jpg'), '新左栏必须从墙位移除')
  assert.equal(new Set(next.tiles).size, 2)
  invariants(next, 2)
})

check('背景单节拍同时换 3 个不同墙位，墙位仍无重复', () => {
  const state = createWallState(ALL, PERSONS, TILE_COUNT, seedRng(21))
  const before = state.tiles.slice()
  const next = tickBackground(state, seedRng(22), 3)
  const changed = next.tiles.filter((url, i) => url !== before[i]).length
  assert.equal(changed, 3, '一个节拍应同时替换 3 个墙位')
  assert.equal(new Set(next.tiles).size, TILE_COUNT, '替换后墙位不得重复')
  invariants(next)
})

check('单节拍 3 张跨越队列补位：补位后 3 张仍互不重复、不撞现有墙位', () => {
  const all = ['p1.jpg', 'p2.jpg', 'a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg']
  const persons = ['p1.jpg', 'p2.jpg']
  let state = createWallState(all, persons, 5, seedRng(23))
  // 8 张、5 个墙位、1 张左栏 → 背景候选只有 2 张；一次换 3 张必须中途补队列
  for (let i = 0; i < 30; i++) {
    state = tickBackground(state, seedRng(24 + i), 3)
    invariants(state, 5)
  }
})

check('一个完整节拍：旧左栏不会在退位当拍被抽回背景', () => {
  let state = createWallState(ALL, PERSONS, TILE_COUNT, seedRng(31))
  const oldLeft = state.left
  state = tickWall(state, seedRng(32))
  invariants(state)
  assert.ok(!state.tiles.includes(oldLeft), '旧左栏必须等下一拍才可能进入背景')
})

check('人像少于 2 张时左栏不轮换', () => {
  const all = ['p1.jpg', 'a.jpg', 'b.jpg', 'c.jpg']
  const state = createWallState(all, ['p1.jpg'], 3, seedRng(6))
  const next = tickLeft(state, seedRng(8))
  assert.equal(next, state, '只有一张人像时不应改变状态')
})

console.log(`\n${pass} passed, 0 failed`)
