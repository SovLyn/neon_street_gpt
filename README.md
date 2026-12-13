# 霓虹街区 · Neon Street

可静态托管的 3D 低多边形单街区：沿运河的霓虹商铺、湿路反光、水波倒影、红绿灯与车流、雨中撑伞的行人，以及低频随机彩蛋（UFO、全街霓虹闪烁）。Rust/WebAssembly 负责生成与模拟，TypeScript/three.js 负责渲染与交互，画面带 Bloom 辉光。

[源码仓库](https://github.com/SovLyn/neon_street_gpt) · [在 GitHub Pages 打开街区](https://sovlyn.github.io/neon_street_gpt/)

[![街区实机画面：夜雨中的招牌、车流、行人和运河倒影](docs/waterfront.jpg)](https://sovlyn.github.io/neon_street_gpt/)

## 操作与分享

- 拖动场景旋转镜头，滚轮缩放；点击招牌触发闪烁、点击路灯开关灯光、点击水面激起涟漪。
- 拖动时间滑块调整昼夜，点击播放按钮启停自动昼夜循环；切换晴/雨。时间联动光照、霓虹、窗灯和车流密度。
- 四套配色：电光樱、薄荷潮、琥珀夜、紫罗兰。四个预设：樱色夜雨、晴空午后、落日余晖、凌晨微光。预设组合时间、天气和配色；「换一条街」随机更换种子。
- 「摄影模式」隐藏操作界面并暂停模拟；提示会淡出。可继续拖动、缩放取景。按 **C** 开关色差、**G** 开关胶片颗粒、**P** 导出当前画面的 PNG，按 **Esc** 返回并清除滤镜。
- 「分享」尝试复制当前链接；若剪贴板不可用，可手动复制。示例：`?hour=21.5&rain=1&theme=0&seed=91`。

| 参数 | 取值 | 默认 |
| --- | --- | --- |
| `hour` | `[0, 24)` 的十进制小时，`21.5` 表示 21:30 | `21.5` |
| `rain` | `0` 晴，`1` 雨 | `1` |
| `theme` | `0`–`3`，按上方配色顺序 | `0` |
| `seed` | `0`–`4294967295` 的整数 | `91` |

缺失或无效的参数各自回退到默认值。自动循环开关（`auto`）和摄影模式不保存；重新打开链接时均关闭。链接不保存镜头或模拟进度。

## 本地运行与验证

需要 Node.js 20.19–20.x 或 22.12+（CI 用 Node.js 22）、npm、rustup 与 Rust stable。桌面浏览器须支持 WebGL 2 和 WebAssembly。Linux 请安装含中文和日文的 CJK 字体，例如 Debian/Ubuntu 的 `sudo apt-get install fonts-noto-cjk`，否则招牌可能显示方框。

```sh
git clone https://github.com/SovLyn/neon_street_gpt.git
cd neon_street_gpt
rustup toolchain install stable --profile minimal --component rustfmt --component clippy --target wasm32-unknown-unknown
rustup override set stable
cargo install wasm-pack --version 0.15.1 --locked
npm ci
npm run wasm
npm run dev
```

打开 Vite 输出的本地地址；修改 Rust 后重新运行 `npm run wasm`。在仓库根目录另开终端可执行构建和检查：

```sh
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` 已包含 `npm run typecheck`，并使用预先生成的 `pkg/`。Linux 如缺浏览器系统依赖，用 `npx playwright install --with-deps chromium`。Playwright 默认自行启动 `dist/` 的本地预览；手动预览运行 `npm run preview`。也可对线上部署运行相同测试：

```sh
BASE_URL=https://sovlyn.github.io/neon_street_gpt/ npm run test:e2e
```

PowerShell：`$env:BASE_URL = 'https://sovlyn.github.io/neon_street_gpt/'; npm run test:e2e; Remove-Item Env:BASE_URL`。

## 结构与部署

- `src/`：Rust 种子生成、交通与行人、时间和天气、水波、雨粒子与随机事件；`wasm-bindgen` 经 `wasm-pack` 编译到 `pkg/`。
- `index.html`、`web/`：入口、three.js 场景图层、镜头与拾取、UI、配色和 URL；TypeScript 类型检查，Vite 打包到 `dist/`；`playwright.config.ts`、`tests/` 用于 Chromium 浏览器测试。
- [`.github/workflows/pages.yml`](.github/workflows/pages.yml)：在 PR、推送至 `master` 或手动触发时运行 Rust 检查、WASM 与前端构建、Chromium 测试。仅非 PR 的 `master` 运行在验证通过后上传 `dist/` 并部署。仓库 Settings → Pages → Build and deployment → Source 设为 **GitHub Actions**；Vite 使用 `./` 相对基路径，适用于仓库子路径。

## 资产与许可

- 楼宇、街道、运河、车辆、人物、雨、天空以及霓虹招牌图案为程序化几何、着色器或 Canvas 绘制；界面图标为项目内的 SVG。没有借用的美术素材、捆绑字体或 CDN 资产。招牌与界面文字依赖操作系统字体，字形和排版可能因平台而异。
- 上游**代码依赖**：three.js、Vite 为 MIT；TypeScript、Playwright Test 为 Apache-2.0；Rust 的 `wasm-bindgen` 为 MIT 或 Apache-2.0。随站点分发的[第三方许可声明](public/THIRD-PARTY-NOTICES.txt)仅适用于对应上游代码，不构成本项目原创代码或美术的授权。其他依赖以各自上游许可为准。

## 已知限制

以支持 WebGL 2 的桌面浏览器为目标，仅生成一个街区；无移动端适配或低性能降级，无音效、第一人称漫游、小游戏或后端。后续候选项见 [TODO.md](TODO.md)。

[实现分工与模型选择](docs/implementation.md)
