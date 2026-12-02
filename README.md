# 本地 PDF 工具箱 — 纯本地隐私 PDF 工具站 MVP

中文单页静态站：**文件永不上传，全部在浏览器本地处理**。无后端、无账号、无数据库，零服务器成本。

## 功能（MVP，全部已实测通过）

| 工具 | 说明 |
|---|---|
| PDF 合并 | 多文件拖入，拖动/上下按钮排序，合并成一个 PDF |
| PDF 拆分 | 按页码范围拆，如 `1-3,5,8-10`，每个范围一个文件，多文件可打包 ZIP |
| PDF 压缩 | 选目标档位（1MB / 500KB / 200KB 以下）；先无损重排，不够再逐档降低画质光栅化，直到达标或体积最小；如实显示压缩前后大小与是否达标 |
| PDF 转图片 | 按页导出 PNG / JPG，可选 72 / 150 / 300 DPI，单张下载或打包 ZIP |

每个工具都显示处理前后文件大小。首页明确写“文件不上传，只在你的浏览器里处理”。

## Pro 变现预留（仅占位，未接支付、未注册账号）

批量处理 / OCR 文字识别 / 去水印，标价 **¥29.9 一次性**，按钮目前只弹提示“即将上线”。基础功能永久免费不限次。

## 技术

- `pdf-lib` 1.17.1（合并/拆分/压缩重排）、`pdf.js` 4.2.67（渲染/读页数）、`JSZip` 3.10.1（打包下载）
- 全部依赖已下载到 `assets/vendor/`，**不依赖任何 CDN，离线也能跑**（首次加载后断网可用）
- 纯静态：`index.html` + `assets/`（`style.css`、`app.js`、`vendor/`）

## 本地打开方法

直接双击 `index.html` 用浏览器打开即可（ES module + file 协议下 pdf.js worker 可正常加载；如个别浏览器拦截本地模块，改用下面任一本地服务器方式）：

```bash
# 方式一：Python（无需安装）
cd pdf-tools && python3 -m http.server 8321
# 打开 http://127.0.0.1:8321/

# 方式二：Node
npx serve .
```

## 部署（零成本）

只上传 `index.html` + `assets/` 即可，`node_modules/`、`test/`、`package*.json` 不用传。

### Cloudflare Pages

1. 打开 [dash.cloudflare.com](https://dash.cloudflare.com) → Workers & Pages → Create → Pages → Upload assets
2. 项目名如 `pdf-tools`，把 `index.html` 和 `assets/` 文件夹拖进去部署
3. 得到 `https://pdf-tools.pages.dev`，可再绑自己的域名

### Vercel

```bash
npm i -g vercel   # 或直接用网页版拖拽
cd pdf-tools && vercel --prod
# 按提示选静态项目即可；或在 vercel.com 直接拖入 index.html + assets/ 文件夹
```

也可推到 GitHub 后在 Pages / Vercel 里选仓库自动部署。

## 实测结果（2026-11-30，真实 Chromium 端到端，`test/e2e.mjs`，6/6 通过）

测试文件：`test-a.pdf`（3 页文字，1,678 字节）、`test-b.pdf`（2 页文字，1,345 字节）、`test-photo.pdf`（3 页大图，5,268,637 字节）

| 测试 | 结果 |
|---|---|
| 首页隐私声明 | 可见“文件不上传”字样 ✓ |
| 合并 | test-a + test-b → 5 页，2,342 字节 ✓ |
| 拆分 | test-a.pdf `1-2` → 2 页，1,344 字节 ✓ |
| 压缩 | 5,268,637 字节 → **934,703 字节（17.7%）**，3 页，目标 1MB **已达标** ✓ |
| 转图片 | 3 页 → ZIP 内 3 张 PNG，PNG 魔数校验通过 ✓ |
| 无外部请求 | 处理全程 0 个外部网络请求，全部为本地 127.0.0.1 ✓ |

另有冒烟测试（`test/smoke.mjs`）：桌面 + 390px 手机截图，控制台 0 错误，手机宽度横向溢出 0px。截图在 `test/shot-desktop.png`、`test/shot-mobile.png`，下载产物在 `test/out/`。

## 已知局限（诚实说明）

- 压缩对纯文字/矢量 PDF 主要靠无损重排，体积下降有限；对图片型 PDF 靠光栅化降画质，效果显著但会丢失文字可选性（页面变图片）。界面已如实提示“已尽力”。
- 超大文件（几百 MB / 上千页）在手机浏览器上可能内存吃紧；桌面端无压力。
- 拆分、转图目前一次处理一个文件（批量处理是 Pro 功能）。

## 目录结构

```
pdf-tools/
├── index.html            # 单页应用入口
├── assets/
│   ├── style.css         # 样式（含手机适配）
│   ├── app.js            # 四个工具的全部逻辑
│   └── vendor/           # 本地依赖：pdf-lib.min.js / pdf.min.mjs / pdf.worker.min.mjs / jszip.min.js
├── test/                 # 测试脚本、测试 PDF、截图与下载产物
├── package.json          # 依赖清单（仅用于本地测试，不参与部署）
└── README.md
```

## 重新跑测试

```bash
npm install
node test/gen-pdfs.js test/gen-photo-pdf.js  # 生成测试 PDF（已生成，可跳过）
npx playwright install chromium              # 首次需下载浏览器
node test/e2e.mjs    # 端到端 6 项
node test/smoke.mjs  # 冒烟 + 截图
```

注意：`test/e2e.mjs` 用 `executablePath` 指向 `~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`；如本机 Playwright 版本不同导致路径变化，需相应调整。
