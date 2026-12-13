// 生成 App 图标：三层圆环（吸气/屏息/呼气），输出 RGBA PNG
// 用法：node make-icon.js <out.png> [画布边长] [圆形背板直径]
//   设备图标规范：画布 248，背板 240（四周各留 4px 透明安全区）
//   商店图标规范：画布 240，背板 240（圆形满版，圆外透明）
const fs = require('fs')
const zlib = require('zlib')

const S = parseInt(process.argv[3] || '248', 10)   // 画布边长
const D = parseInt(process.argv[4] || '240', 10)   // 圆形背板直径
const SS = 4                                        // 超采样倍数
const W = S * SS
const R = (D / 2) * SS                              // 背板半径（超采样尺度）

const BG      = [11, 15, 20, 255]     // #0B0F14
const ARCS = [
  { r: 0.400, w: 0.062, color: [0x3E, 0xDC, 0xC8] },  // 青 吸气
  { r: 0.300, w: 0.058, color: [0xFF, 0xC2, 0x4B] },  // 琥珀 屏息
  { r: 0.204, w: 0.054, color: [0x7C, 0x8C, 0xFF] }   // 蓝紫 呼气
]
const START = -Math.PI / 2
const SWEEP = Math.PI * 2 * 0.82

function dist(px, py, cx, cy) { return Math.hypot(px - cx, py - cy) }

// 采样一层的颜色（返回 null 表示透明）
function sample(x, y) {
  const cx = W / 2, cy = W / 2
  if (dist(x, y, cx, cy) > R) return null

  for (const a of ARCS) {
    const ar = a.r * W
    const half = (a.w * W) / 2
    const d = dist(x, y, cx, cy)
    // 环体
    if (Math.abs(d - ar) <= half) {
      const ang = Math.atan2(y - cy, x - cx)
      let rel = ang - START
      while (rel < 0) rel += Math.PI * 2
      if (rel <= SWEEP) return a.color
    }
    // 圆头端帽
    const ex = cx + Math.cos(START) * ar, ey = cy + Math.sin(START) * ar
    const fx = cx + Math.cos(START + SWEEP) * ar, fy = cy + Math.sin(START + SWEEP) * ar
    if (dist(x, y, ex, ey) <= half || dist(x, y, fx, fy) <= half) return a.color
  }
  return BG
}

const raw = Buffer.alloc(W * W * 4)
for (let y = 0; y < W; y++) {
  for (let x = 0; x < W; x++) {
    const c = sample(x, y)
    const i = (y * W + x) * 4
    if (c) { raw[i] = c[0]; raw[i+1] = c[1]; raw[i+2] = c[2]; raw[i+3] = 255 }
  }
}

// 下采样到 S × S（按 alpha 加权，避免透明边缘出现黑边）
const out = Buffer.alloc(S * S * 4)
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * W + (x * SS + dx)) * 4
        const al = raw[i + 3]
        r += raw[i] * al; g += raw[i+1] * al; b += raw[i+2] * al
        a += al; n++
      }
    }
    const o = (y * S + x) * 4
    if (a === 0) { out[o] = 0; out[o+1] = 0; out[o+2] = 0; out[o+3] = 0 }
    else {
      out[o] = Math.round(r / a); out[o+1] = Math.round(g / a); out[o+2] = Math.round(b / a)
      out[o+3] = Math.round(a / n)
    }
  }
}

// ---- 手写 PNG 编码 ----
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0)
  return Buffer.concat([len, body, crc])
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4)
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0

const stride = S * 4
const scan = Buffer.alloc((stride + 1) * S)
for (let y = 0; y < S; y++) {
  scan[y * (stride + 1)] = 0
  out.copy(scan, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(scan, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
])

const target = process.argv[2] || 'icon.png'
fs.writeFileSync(target, png)
console.log('icon written:', target, png.length + ' bytes', S + 'x' + S + ' 背板 Ø' + D)
