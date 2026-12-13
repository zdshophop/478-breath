import { createWidget, widget, align, prop, event } from '@zos/ui'
import { setInterval, clearInterval } from '@zos/timer'
import { setPageBrightTime, pauseDropWristScreenOff } from '@zos/display'
import { LocalStorage } from '@zos/storage'
import {
  Vibrator,
  VIBRATOR_SCENE_SHORT_LIGHT,
  VIBRATOR_SCENE_SHORT_MIDDLE,
  VIBRATOR_SCENE_NOTIFICATION
} from '@zos/sensor'

/* ============================================================
 *  可调参数：改这里就能换节奏 / 配色
 * ============================================================ */
const PHASES = [
  { key: 'in',   label: '吸 气', sec: 4, color: 0x3EDCC8 }, // 青绿
  { key: 'hold', label: '屏 息', sec: 7, color: 0xFFC24B }, // 琥珀
  { key: 'out',  label: '呼 气', sec: 8, color: 0x7C8CFF }  // 蓝紫
]

const ROUNDS_DEFAULT = 4
const ROUNDS_MIN = 1
const ROUNDS_MAX = 12
const CYCLE_SEC = PHASES.reduce((a, b) => a + b.sec, 0)   // 一轮 19 秒

/* ============================================================
 *  视觉参数（480 x 480 圆形屏）
 * ============================================================ */
const W = 480
const H = 480
const CX = 240
const CY = 240

const RING_R = 206
const RING_W = 18
const RING_BOX = RING_R * 2

const C_TRACK    = 0x1B232C
const C_WHITE    = 0xF4F9FF
const C_GREY     = 0x6C7A8A
const C_DIM      = 0x4A5560
const C_DOT_OFF  = 0x1F2833
const C_DOT_DONE = 0x5A6B7A
const C_IDLE_ARC = 0x1F3A38

const TICK = 80
const KEEP_ON_MS = 30 * 60 * 1000   // 保持亮屏 30 分钟

/* ============================================================
 *  持久化
 * ============================================================ */
const store = new LocalStorage()

function loadRounds() {
  let n = parseInt(store.getItem('rounds', ROUNDS_DEFAULT), 10)
  if (!n || n < ROUNDS_MIN) n = ROUNDS_DEFAULT
  if (n > ROUNDS_MAX) n = ROUNDS_MAX
  return n
}

/* ============================================================
 *  运行时状态
 * ============================================================ */
let state = 'idle'   // idle | running | paused | config | done
let pi = 0
let round = 1
let elapsed = 0
let rounds = loadRounds()

let timer = null
let vibrator = null

let arcProg = null
let txtPhase = null
let txtNum = null
let txtMeta = null
let hitArea = null
let chip = null
let cfgLeft = null
let cfgMid = null
let cfgRight = null
let dots = []

let dotsKey = ''
let lastNum = ''

/* ============================================================
 *  工具
 * ============================================================ */
function fmt(sec) {
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return m + ':' + (s < 10 ? '0' + s : '' + s)
}

function buzz(mode) {
  try {
    if (vibrator) {
      vibrator.setMode(mode)
      vibrator.start()
    }
  } catch (e) {}
}

function show(w, visible) {
  if (w) w.setProperty(prop.VISIBLE, visible)
}

function paintDots() {
  const key = rounds + '|' + round + '|' + state + '|' + pi
  if (key === dotsKey) return
  dotsKey = key

  const n = rounds
  const gap = n > 8 ? 14 : 18
  const startX = CX - ((n - 1) * gap) / 2
  const curColor = PHASES[pi].color

  for (let i = 0; i < dots.length; i++) {
    const d = dots[i]
    if (i >= n) {
      d.setProperty(prop.MORE, { radius: 0, color: C_DOT_OFF })
      continue
    }
    let color = C_DOT_OFF
    let radius = 4
    if (i < round - 1 || state === 'done') {
      color = C_DOT_DONE
    } else if (i === round - 1) {
      color = curColor
      radius = 5
    }
    d.setProperty(prop.MORE, { center_x: startX + i * gap, radius: radius, color: color })
  }
}

/**
 * 画圆弧。v = 弧长占比 0~1
 * 吸气：从 12 点顺时针长出来
 * 屏息：满圈
 * 呼气：终点固定在 12 点，起点顺时针推进（环从尾部收回）
 */
function setArc(v, color) {
  const ph = PHASES[pi]
  const vv = Math.max(0.006, Math.min(1, v))
  let start = -90
  let end = -90 + 360 * vv

  if (ph && ph.key === 'out' && state !== 'config' && state !== 'idle') {
    start = -90 + 360 * (1 - vv)
    end = 270
  }

  const p = { start_angle: start, end_angle: end }
  if (color !== undefined) p.color = color
  arcProg.setProperty(prop.MORE, p)
}

function setNum(text, size, color) {
  if (text === lastNum) {
    txtNum.setProperty(prop.MORE, { text_size: size, color: color })
    return
  }
  lastNum = text
  txtNum.setProperty(prop.MORE, { text: text, text_size: size, color: color })
}

/* ============================================================
 *  渲染
 * ============================================================ */
function paint() {
  const isCfg = state === 'config'
  show(cfgLeft, isCfg)
  show(cfgMid, isCfg)
  show(cfgRight, isCfg)
  show(chip, state === 'idle')

  if (state === 'idle') {
    pi = 0
    setArc(1, C_IDLE_ARC)
    txtPhase.setProperty(prop.MORE, { text: '准 备', color: PHASES[0].color })
    setNum('4', 140, C_WHITE)
    txtMeta.setProperty(prop.MORE, { text: '轻触表盘开始', color: C_GREY })
    if (chip) chip.setProperty(prop.MORE, { text: '轮数 ' + rounds + '  ›' })
    paintDots()
    return
  }

  if (isCfg) {
    setArc(rounds / ROUNDS_MAX, 0x2E6E66)
    txtPhase.setProperty(prop.MORE, { text: '轮  数', color: PHASES[0].color })
    setNum('' + rounds, 140, C_WHITE)
    txtMeta.setProperty(prop.MORE, { text: '左 −    右 +    中 确定', color: C_GREY })
    paintDots()
    return
  }

  if (state === 'done') {
    setArc(1, 0x2E403F)
    txtPhase.setProperty(prop.MORE, { text: '完 成', color: PHASES[0].color })
    setNum(fmt(rounds * CYCLE_SEC), 76, C_WHITE)
    txtMeta.setProperty(prop.MORE, { text: rounds + ' 轮结束 · 轻触重来', color: C_GREY })
    paintDots()
    return
  }

  const ph = PHASES[pi]
  const dur = ph.sec * 1000
  const p = Math.min(1, elapsed / dur)
  const remain = Math.max(1, Math.ceil((dur - elapsed) / 1000))

  let v = 1
  if (ph.key === 'in') v = p
  if (ph.key === 'out') v = 1 - p

  const paused = state === 'paused'
  setArc(v, paused ? C_DIM : ph.color)

  txtPhase.setProperty(prop.MORE, {
    text: paused ? '已暂停' : ph.label,
    color: paused ? C_GREY : ph.color
  })
  setNum('' + remain, 140, paused ? 0x93A3B4 : C_WHITE)
  txtMeta.setProperty(prop.MORE, {
    text: '第 ' + round + ' / ' + rounds + ' 轮',
    color: C_GREY
  })
  paintDots()
}

/* ============================================================
 *  计时与流程
 * ============================================================ */
function advance() {
  pi += 1
  if (pi >= PHASES.length) {
    pi = 0
    round += 1
    if (round > rounds) {
      finish()
      return
    }
  }
  const ph = PHASES[pi]
  buzz(ph.key === 'hold' ? VIBRATOR_SCENE_SHORT_LIGHT : VIBRATOR_SCENE_SHORT_MIDDLE)
}

function tick() {
  if (state !== 'running') return

  elapsed += TICK
  let dur = PHASES[pi].sec * 1000
  let guard = 0

  while (elapsed >= dur && state === 'running' && guard < 8) {
    elapsed -= dur
    advance()
    dur = PHASES[pi] ? PHASES[pi].sec * 1000 : dur
    guard += 1
  }

  if (state === 'running') paint()
}

function startTimer() {
  stopTimer()
  timer = setInterval(tick, TICK)
}

function stopTimer() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

function start() {
  state = 'running'
  pi = 0
  round = 1
  elapsed = 0
  dotsKey = ''
  lastNum = ''
  buzz(VIBRATOR_SCENE_SHORT_MIDDLE)
  paint()
  startTimer()
}

function finish() {
  state = 'done'
  stopTimer()
  buzz(VIBRATOR_SCENE_NOTIFICATION)
  paint()
}

function reset() {
  state = 'idle'
  pi = 0
  round = 1
  elapsed = 0
  dotsKey = ''
  stopTimer()
  paint()
}

function toggle() {
  if (state === 'idle') {
    start()
  } else if (state === 'running') {
    state = 'paused'
    stopTimer()
    paint()
  } else if (state === 'paused') {
    state = 'running'
    paint()
    startTimer()
  } else if (state === 'done') {
    reset()
  }
}

function openConfig() {
  state = 'config'
  dotsKey = ''
  lastNum = ''
  paint()
}

function closeConfig() {
  store.setItem('rounds', rounds)
  state = 'idle'
  dotsKey = ''
  lastNum = ''
  paint()
}

function changeRounds(delta) {
  const next = Math.min(ROUNDS_MAX, Math.max(ROUNDS_MIN, rounds + delta))
  if (next === rounds) return
  rounds = next
  dotsKey = ''
  paint()
}

/* ============================================================
 *  页面
 * ============================================================ */
Page({
  build() {
    vibrator = new Vibrator()

    // 常亮：本页不因超时 / 放下手腕而熄屏
    try {
      setPageBrightTime({ brightTime: KEEP_ON_MS })
      pauseDropWristScreenOff({ duration: KEEP_ON_MS })
    } catch (e) {}

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: 0x000000 })

    createWidget(widget.ARC, {
      x: CX - RING_R,
      y: CY - RING_R,
      w: RING_BOX,
      h: RING_BOX,
      radius: RING_R,
      start_angle: -90,
      end_angle: 270,
      line_width: RING_W,
      color: C_TRACK
    })

    arcProg = createWidget(widget.ARC, {
      x: CX - RING_R,
      y: CY - RING_R,
      w: RING_BOX,
      h: RING_BOX,
      radius: RING_R,
      start_angle: -90,
      end_angle: 270,
      line_width: RING_W,
      color: PHASES[0].color
    })

    // 轮次点：先造满 ROUNDS_MAX 个，用不到的收起
    dots = []
    for (let i = 0; i < ROUNDS_MAX; i++) {
      dots.push(
        createWidget(widget.CIRCLE, {
          center_x: CX,
          center_y: 102,
          radius: 0,
          color: C_DOT_OFF
        })
      )
    }

    txtPhase = createWidget(widget.TEXT, {
      x: 0, y: 130, w: W, h: 34,
      text: '准 备',
      text_size: 22,
      color: PHASES[0].color,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V
    })

    txtNum = createWidget(widget.TEXT, {
      x: 0, y: 168, w: W, h: 156,
      text: '4',
      text_size: 140,
      color: C_WHITE,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V
    })

    txtMeta = createWidget(widget.TEXT, {
      x: 0, y: 336, w: W, h: 28,
      text: '轻触表盘开始',
      text_size: 21,
      color: C_GREY,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V
    })

    // 全屏热区：开始 / 暂停 / 继续 / 重来
    hitArea = createWidget(widget.FILL_RECT, {
      x: 0, y: 0, w: W, h: H,
      color: 0x000000,
      alpha: 1
    })
    hitArea.addEventListener(event.CLICK_DOWN, () => {
      toggle()
    })

    // 轮数入口（在热区之上，仅 idle 显示）
    chip = createWidget(widget.TEXT, {
      x: 0, y: 388, w: W, h: 26,
      text: '轮数 ' + rounds + '  ›',
      text_size: 19,
      color: C_DIM,
      align_h: align.CENTER_H,
      align_v: align.CENTER_V
    })
    chip.addEventListener(event.CLICK_DOWN, () => {
      openConfig()
    })

    // 轮数设置三分区：左减 / 中确定 / 右加
    const zone = (x) => {
      const z = createWidget(widget.FILL_RECT, {
        x: x, y: 0, w: 160, h: H,
        color: 0x000000,
        alpha: 1
      })
      z.setProperty(prop.VISIBLE, false)
      return z
    }
    cfgLeft = zone(0)
    cfgMid = zone(160)
    cfgRight = zone(320)

    cfgLeft.addEventListener(event.CLICK_DOWN, () => changeRounds(-1))
    cfgMid.addEventListener(event.CLICK_DOWN, () => closeConfig())
    cfgRight.addEventListener(event.CLICK_DOWN, () => changeRounds(1))

    paint()
  },

  onDestroy() {
    stopTimer()
    try {
      if (vibrator) vibrator.stop()
    } catch (e) {}
  }
})
