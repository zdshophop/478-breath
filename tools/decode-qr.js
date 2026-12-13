// 把 qrcode-terminal 打印的字符画二维码还原成图片，再用 jsQR 解出内容
// 用法：node tools/decode-qr.js <日志文件>
const fs = require('fs')
const jsQR = require('jsqr')

const src = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/)

// 只保留由方块字符组成的行
const BLOCK = /^[█▀▄ ]{20,}$/
const rows = src.filter((l) => BLOCK.test(l.replace(/\s+$/, '')) && l.indexOf('█') >= 0)
if (!rows.length) {
  console.error('没找到字符画二维码')
  process.exit(1)
}

const W = Math.max(...rows.map((r) => r.length))
const padded = rows.map((r) => r.padEnd(W, ' '))

// 每个字符 = 上下两个模块
function buildMatrix(flip, invert) {
  const h = padded.length * 2
  const grid = []
  for (let y = 0; y < h; y++) grid.push(new Array(W).fill(0))
  for (let y = 0; y < padded.length; y++) {
    for (let x = 0; x < W; x++) {
      const ch = padded[y][x]
      let top = 0, bottom = 0
      if (ch === '█') { top = 1; bottom = 1 }
      else if (ch === '▀') { top = 1; bottom = 0 }
      else if (ch === '▄') { top = 0; bottom = 1 }
      const r0 = flip ? h - 1 - y * 2 : y * 2
      const r1 = flip ? h - 1 - (y * 2 + 1) : y * 2 + 1
      grid[r0][x] = top
      grid[r1][x] = bottom
    }
  }
  if (invert) {
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) grid[y][x] = 1 - grid[y][x]
  }
  return grid
}

function toImage(grid, scale, border) {
  const gh = grid.length
  const gw = grid[0].length
  const w = (gw + border * 2) * scale
  const h = (gh + border * 2) * scale
  const data = new Uint8ClampedArray(w * h * 4).fill(255)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (grid[y][x] !== 1) continue
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const px = ((y + border) * scale + dy) * w + ((x + border) * scale + dx)
          data[px * 4] = 0
          data[px * 4 + 1] = 0
          data[px * 4 + 2] = 0
        }
      }
    }
  }
  return { data, w, h }
}

let found = null
outer:
for (const flip of [false, true]) {
  for (const invert of [false, true]) {
    const grid = buildMatrix(flip, invert)
    for (const scale of [4, 6, 8]) {
      const img = toImage(grid, scale, 4)
      const res = jsQR(img.data, img.w, img.h, { inversionAttempts: 'attemptBoth' })
      if (res && res.data) {
        found = { text: res.data, flip, invert, scale, grid }
        break outer
      }
    }
  }
}

if (!found) {
  console.error('解码失败：矩阵还原方式不匹配')
  process.exit(2)
}

console.log('DECODED:', found.text)
console.log('variant : flip=' + found.flip + ' invert=' + found.invert + ' scale=' + found.scale)
console.log('grid    : ' + found.grid.length + ' x ' + found.grid[0].length)
