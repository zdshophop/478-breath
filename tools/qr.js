// 用法：node tools/qr.js "<预览地址>" [输出文件]
// 生成一张可扫描的二维码 PNG（黑底白码，方便手表/手机摄像头识别）
const path = require('path')
const fs = require('fs')

function loadQR() {
  const candidates = [
    'qrcode',
    path.join(__dirname, 'node_modules', 'qrcode'),
    '/tmp/qrtool/node_modules/qrcode'
  ]
  for (const c of candidates) {
    try { return require(c) } catch (e) { /* next */ }
  }
  throw new Error('找不到 qrcode 模块，先执行 npm i qrcode')
}

const QR = loadQR()
const text = process.argv[2]
const out = process.argv[3] || path.join(__dirname, '..', 'qr-preview.png')

if (!text) {
  console.error('用法：node tools/qr.js "<url>" [out.png]')
  process.exit(1)
}

QR.toFile(out, text, {
  errorCorrectionLevel: 'M',
  type: 'png',
  margin: 4,
  width: 720,
  color: { dark: '#000000', light: '#FFFFFF' }
}, (err) => {
  if (err) { console.error(err.message); process.exit(1) }
  console.log('QR written:', out)
  console.log('Content   :', text)
})
