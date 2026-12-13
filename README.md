# 4-7-8 呼吸 · Amazfit T-Rex 3

吸气 4 秒 → 屏息 7 秒 → 呼气 8 秒，默认 4 轮（76 秒），轮数可在表盘上改到 1–12。
外圈圆环显示「气量」，中间是动作文字 + 倒计时数字，每个阶段切换有震动提示，练习全程不熄屏。

**已用 Zeus CLI v1.10.3 打包通过**，appId `1141368`，产物：`app/dist/1141368-478_Breath-1.0.0-*.zab`
（根目录 `478-Breath-TRex3-1.0.0.zab` 是同一包的固定命名副本，含 480×480 与 466×466 两种圆屏）

**隐私政策在线地址**：<https://zdshophop.github.io/478-breath/>　源文件在 `docs/`，改完推送即自动更新。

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

## 一、先在电脑上看效果

双击 `index.html`。点表盘开始，空格暂停，`R` 重置。

## 二、装到手表上

工具链本机已经有了（`zeus` 已全局安装）。现在缺的只有两步：

**1. appId 已设定**

`app.json` 里的 `appId` 为 `1141368`（已在 console.zepp.com 注册）。
换账号或换应用时改这一项即可，改完重新 `zeus build`。

**2. 登录 + 推送到手表**

```bash
cd app
zeus login      # 扫码登录 Zeus 开发者账号
zeus dev        # 手表开开发者模式，扫终端里的二维码
```

手表端开发者模式：Zepp App → 我的 → 设置 → 关于 → 连点版本号 →
回到「设置」出现「开发者模式」→ 打开「蓝牙调试」。

或者只想要预览效果、不装到手表：

```bash
zeus preview
```

**3. 正式安装包**

```bash
zeus build       # 已跑通，产物在 dist/*.zab
```

## 三、常亮与轮数

### 常亮不熄屏

`app/page/index.js` 里，页面 `build()` 时调用了两个接口（都在 `@zos/display`）：

```js
setPageBrightTime({ brightTime: 30 * 60 * 1000 })       // 页面保持亮屏 30 分钟
pauseDropWristScreenOff({ duration: 30 * 60 * 1000 })   // 放下手腕也不熄屏
```

第二个是关键——默认手表一垂腕就灭屏，光设亮屏时间不够。两个都是**限时**的，
到时自动恢复系统行为，页面销毁时也会重置，不会把系统设置改坏。

想更久就改 `KEEP_ON_MS` 常量。注意长时间常亮会明显费电。

### 自定义循环次数

表盘空闲状态下，底部有「轮数 4 ›」，点它进入设置：

- 点屏幕**左三分之一** = 减一轮
- 点**右三分之一** = 加一轮
- 点**中间** = 确定返回

范围 1–12 轮，顶部圆点会跟着数量自动排布（超过 8 轮时间距收窄）。
选完的值用 `@zos/storage` 的 `LocalStorage` 存下来，下次打开还是这个数。

这需要 `app.json` 里声明权限：

```json
"permissions": ["device:os.local_storage"]
```

## 四、想换节奏？改这几个常量

`app/page/index.js` 顶部：

```js
const PHASES = [
  { key: 'in',   label: '吸 气', sec: 4, color: 0x3EDCC8 }, // 青绿
  { key: 'hold', label: '屏 息', sec: 7, color: 0xFFC24B }, // 琥珀
  { key: 'out',  label: '呼 气', sec: 8, color: 0x7C8CFF }  // 蓝紫
]
const ROUNDS_DEFAULT = 4   // 首次使用的默认轮数
const ROUNDS_MAX = 12      // 可调上限
```

- 换箱式呼吸 4-4-4-4：把 `sec` 改成 4/4/4，再补一段屏息。
- 换颜色：`0xRRGGBB`。

## 五、界面坐标（480 圆屏，designWidth 480）

| 元素 | 位置 |
| --- | --- |
| 圆环 | 圆心 (240,240)，半径 206，线宽 18 |
| 轮次点 | y=102，半径 4 的点，间距 18（>8 轮时 14） |
| 阶段文字 | y=130~164，字号 22 |
| 倒计时 | y=168~324，字号 140 |
| 轮次说明 | y=336~364，字号 21 |
| 轮数入口 | y=388~414，字号 19 |

圆环用 `widget.ARC` 的 `start_angle / end_angle` 驱动，每 80ms 刷新一次：

- **吸气**：起点固定在 12 点，终点顺时针推进 → 环「长出来」
- **屏息**：满圈不动
- **呼气**：终点固定在 12 点，起点顺时针推进 → 环从尾巴收回，像气从身体里流走

震动：吸/呼 用 `SHORT_MIDDLE`，屏息用 `SHORT_LIGHT`，全部结束用 `NOTIFICATION`。
不看屏幕也能靠手感跟上节奏。

## 六、上架素材（`store/`）

| 文件 | 用途 | 规格 |
| --- | --- | --- |
| `icon-240.png` | 控制台「应用 icon」 | 240×240，圆形透明，四周无填充 |
| `shot-1-inhale.png` … `shot-4-done.png` | 应用截图 / 介绍预览图 | 360×360，圆形透明背景，界面铺满 |
| `隐私政策.md` / `.html` | 隐私声明 | 发布成公网 URL 后填进控制台 |
| `商店文案.md` | 名称 / 简介 / 详细介绍（中英） | 直接复制粘贴 |
| `上架清单.md` | 逐项核对表 | 含风险提示 |

设备端图标 `app/assets/default.r/icon.png` 也改成了规范尺寸：248×248 画布、Ø240 圆形背板、四周各 4px 透明安全区。

素材由脚本生成，改了界面后重跑即可：

```bash
node tools/make-icon.js app/assets/default.r/icon.png 248 240   # 设备图标
node tools/make-icon.js store/icon-240.png 240 240              # 商店图标
node tools/make-shots.js                                        # 四张截图
```

`make-shots.js` 用无头 Edge 把 `index.html` 的表盘渲染成 480×480 再降到 360 并套圆形蒙版，
环的绘制按 `page/index.js` 的 `setArc` 复刻（吸气从 12 点顺时针长、呼气从尾部收回）。

## 七、还没做的两件事

1. **实体按键**：目前只有触摸（点任意位置 = 开始/暂停/继续）。
   T-Rex 3 有 4 个实体键，加 `onKey` 就能用 SELECT 键控制，但需要先在实机上确认键码。
2. **多语言界面**：界面文字目前是中文硬编码（吸气/屏息/呼气等 16 处）。
   只上架中国区没问题；要报海外区就得接 `@zos/i18n` 把文案抽出来。
