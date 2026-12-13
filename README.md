# 4-7-8 呼吸 · Amazfit T-Rex 3

吸气 4 秒 → 屏息 7 秒 → 呼气 8 秒，默认 4 轮（76 秒），轮数可在表盘上改到 1–12。
外圈圆环显示「气量」，中间是动作文字 + 倒计时数字，每个阶段切换有震动提示，练习全程不熄屏。

**隐私政策在线地址**：<https://zdshophop.github.io/478-breath/>　源文件在 `docs/`。

```
├── index.html                浏览器高保真预览（点表盘就能跑）
├── README.md
├── 478-Breath-TRex3-1.0.0.zab  打包好的安装包（含 480 与 466 两种圆屏）
├── docs/                     隐私政策网页（GitHub Pages 从这里发布）
│   ├── index.html            网页版
│   └── README.md             同内容 Markdown
├── qr-cloud.png              云端预览安装二维码（有效期 7 天）
├── store/                    上架素材（图标、截图、文案、清单、隐私政策）
├── tools/
│   ├── make-icon.js          生成 App 图标（248 设备版 / 240 商店版）
│   ├── make-shots.js         生成 360×360 商店截图（无头 Edge 渲染）
│   ├── qr.js                 把地址渲染成二维码 PNG
│   └── decode-qr.js          把终端里的字符画二维码解码回字符串
└── app/                      Zepp OS 小程序工程
    ├── app.json              全局配置（appId 1141368 / API 4.0 / 圆形 480 屏）
    ├── app.js                应用入口
    ├── package.json
    ├── page/index.js         全部界面与逻辑
    └── assets/default.r/
        └── icon.png          设备端图标（248×248）
```

---



## 二、上架素材（`store/`）

| 文件 | 用途 | 规格 |
| --- | --- | --- |
| `icon-240.png` | 控制台「应用 icon」 | 240×240，圆形透明，四周无填充 |
| `shot-1-inhale.png` … `shot-4-done.png` | 应用截图 / 介绍预览图 | 360×360，圆形透明背景，界面铺满 |
| `隐私政策.md` / `.html` | 隐私声明 | 已上线，源文件同时放在 `docs/` |



