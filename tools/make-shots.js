// 生成应用商店 360×360 透明圆形截图
// 做法：把 index.html 里的表盘样式与结构抽出来，按指定状态渲染成 480×480，
//       用无头 Edge 截图，再降采样到 360 并套透明圆形蒙版。
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const { PNG } = require('./node_modules/pngjs')

const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'store')
const TMP = path.join(require('os').tmpdir(), 'trex3-shots')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const style = html.match(/<style>([\s\S]*?)<\/style>/)[1]

// 四个状态：吸气 / 屏息 / 呼气 / 完成
// mode: 'grow' 起点钉在 12 点、终点顺时针推进（吸气）
//       'tail' 终点钉在 12 点、起点顺时针推进（呼气）
const C = 2 * Math.PI * 206   // 真实周长，dasharray 用它才不会提前截断
const SHOTS = [
  { file: 'shot-1-inhale.png', c: '#3EDCC8', phase: '吸 气', num: '2', meta: '第 1 / 4 轮', v: 0.52, mode: 'grow', round: 1, rounds: 4, numSize: 150, numColor: '#f4f9ff', chip: '', chipShow: false },
  { file: 'shot-2-hold.png',   c: '#FFC24B', phase: '屏 息', num: '5', meta: '第 1 / 4 轮', v: 1,    mode: 'grow', round: 1, rounds: 4, numSize: 150, numColor: '#f4f9ff', chip: '', chipShow: false },
  { file: 'shot-3-exhale.png', c: '#7C8CFF', phase: '呼 气', num: '6', meta: '第 2 / 4 轮', v: 0.34, mode: 'tail', round: 2, rounds: 4, numSize: 150, numColor: '#f4f9ff', chip: '', chipShow: false },
  { file: 'shot-4-done.png',   c: '#8FD8CD', phase: '完 成', num: '1:16', meta: '4 轮结束 · 轻触重来', v: 1, mode: 'grow', round: 4, rounds: 4, numSize: 74, numColor: '#f4f9ff', chip: '', chipShow: false }
]

function page(s) {
  const dots = Array.from({ length: s.rounds }, (_, i) => {
    const cls = i < s.round - 1 ? 'on' : (i === s.round - 1 ? 'cur' : '')
    return `<i class="${cls}"></i>`
  }).join('')
  const len = C * s.v
  const rot = s.mode === 'tail' ? -90 + 360 * (1 - s.v) : -90
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>
${style}
html,body{width:480px;height:480px;overflow:hidden;display:block;}
body{background:#000;gap:0;}
.watch{border-radius:0;box-shadow:none;width:480px;height:480px;overflow:visible;cursor:default;}
.roundchip{display:none;}
.prog{stroke-dasharray:${len.toFixed(2)} ${C.toFixed(2)};stroke-dashoffset:0;transform:rotate(${rot}deg);}
</style></head><body>
<div class="watch" style="--c:${s.c}">
  <svg class="dial" viewBox="0 0 480 480">
    <circle class="trace-in" cx="240" cy="240" r="170"/>
    <circle class="trace" cx="240" cy="240" r="206"/>
    <circle class="prog" cx="240" cy="240" r="206" style="opacity:1"/>
  </svg>
  <div class="glow" style="transform:scale(${(0.60 + 0.46 * s.v).toFixed(3)});opacity:${(0.14 + 0.42 * s.v).toFixed(3)}"></div>
  <div class="hud">
    <div class="dots">${dots}</div>
    <div class="phase">${s.phase}</div>
    <div class="num" style="font-size:${s.numSize}px;color:${s.numColor}">${s.num}</div>
    <div class="meta">${s.meta}</div>
  </div>
</div>
</body></html>`
}

// ---- 面积平均降采样 ----
function resize(src, sw, sh, dw, dh) {
  const dst = Buffer.alloc(dw * dh * 4)
  const sx = sw / dw, sy = sh / dh
  for (let y = 0; y < dh; y++) {
    const y0 = y * sy, y1 = y0 + sy
    for (let x = 0; x < dw; x++) {
      const x0 = x * sx, x1 = x0 + sx
      let r = 0, g = 0, b = 0, a = 0, wsum = 0
      for (let py = Math.floor(y0); py < Math.ceil(y1); py++) {
        const wy = Math.min(py + 1, y1) - Math.max(py, y0)
        if (wy <= 0 || py < 0 || py >= sh) continue
        for (let px = Math.floor(x0); px < Math.ceil(x1); px++) {
          const wx = Math.min(px + 1, x1) - Math.max(px, x0)
          if (wx <= 0 || px < 0 || px >= sw) continue
          const w = wx * wy
          const i = (py * sw + px) * 4
          const al = src[i + 3] / 255
          r += src[i] * al * w; g += src[i + 1] * al * w; b += src[i + 2] * al * w
          a += src[i + 3] * w; wsum += w
        }
      }
      const o = (y * dw + x) * 4
      if (a === 0) { dst[o] = dst[o + 1] = dst[o + 2] = dst[o + 3] = 0 }
      else {
        const aN = a / wsum
        const k = aN > 0 ? 255 / aN : 0
        dst[o]     = Math.min(255, Math.round(r / wsum * k))
        dst[o + 1] = Math.min(255, Math.round(g / wsum * k))
        dst[o + 2] = Math.min(255, Math.round(b / wsum * k))
        dst[o + 3] = Math.round(aN)
      }
    }
  }
  return dst
}

// ---- 套圆形透明蒙版（边缘 4×4 超采样抗锯齿）----
function circleMask(data, S) {
  const c = S / 2, R = S / 2 - 0.5, N = 4
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let hit = 0
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const px = x + (i + 0.5) / N, py = y + (j + 0.5) / N
        if (Math.hypot(px - c, py - c) <= R) hit++
      }
      const cov = hit / (N * N)
      const o = (y * S + x) * 4
      data[o + 3] = Math.round(data[o + 3] * cov)
    }
  }
  return data
}

function writePNG(file, data, S) {
  const png = new PNG({ width: S, height: S })
  data.copy(png.data)
  fs.writeFileSync(file, PNG.sync.write(png))
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function shoot(file, outPng) {
  try { fs.unlinkSync(outPng) } catch (e) {}
  spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--force-device-scale-factor=1',
    '--window-size=480,480',
    '--user-data-dir=' + path.join(TMP, 'profile'),
    '--default-background-color=00000000',
    '--screenshot=' + outPng,
    'file:///' + file.replace(/\\/g, '/')
  ], { detached: true, stdio: 'ignore' }).unref()

  // Edge 是 GUI 进程，主进程会先退出，只能轮询产物
  for (let i = 0; i < 40; i++) {
    await sleep(250)
    try { if (fs.statSync(outPng).size > 0) return } catch (e) {}
  }
  throw new Error('截图超时: ' + outPng)
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  fs.mkdirSync(TMP, { recursive: true })

  for (const s of SHOTS) {
    const f = path.join(TMP, s.file.replace('.png', '.html'))
    fs.writeFileSync(f, page(s), 'utf8')
    const shotRaw = path.join(TMP, 'raw-' + s.file)
    await shoot(f, shotRaw)

    const src = PNG.sync.read(fs.readFileSync(shotRaw))
    const data = resize(src.data, src.width, src.height, 360, 360)
    circleMask(data, 360)
    writePNG(path.join(OUT, s.file), data, 360)
    console.log('shot:', s.file, src.width + 'x' + src.height, '-> 360x360', fs.statSync(path.join(OUT, s.file)).size + ' bytes')
  }
  console.log('done ->', OUT)
}

main().catch(e => { console.error('FAIL', e.message); process.exit(1) })
