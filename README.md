# Majdata Net

## 项目简介

MajdataNet v2.
你可以在 [提交 32242695](https://github.com/TeamMajdata/MajdataNet/tree/322426952f4bac6f3db4266cc93c079895a34539) 找到v1

## 技术栈

- React 19
- TypeScript
- Vite 7
- Tailwind CSS 4
- React Router 7
- Axios
- SWR (数据获取)
- Framer Motion (动画)
- i18next / react-i18next (国际化)

## i18n 约定

语言包位于 `src/locales/<lang>.json`。每个一级 key 使用 `路由/组件` 命名空间，组件内的文案放在该命名空间对象中：

```json
{
  "song/SongPage": {
    "Download": "Download"
  }
}
```

- 组件中通过 `const { t } = useTranslation()` 使用：`t('song/SongPage.Download')`；非 React 代码使用 `import i18n from '@/i18n'` 后调用 `i18n.t(...)`。
- key 的类型由 `en.json` 生成，写错 key 会在 `tsc` 时报错，所以新增文案时先加到 `en.json`。
- 不要写行内 fallback，缺失的文案会自动回退到英文。
- 不要拼接字符串：动态内容用插值 `{{name}}`；数量用复数后缀 `_one` / `_other` 并传 `count`（中日韩只需要 `_other`）；需要嵌入标签或组件时用 `<Trans>`。
- 日期和数字用 `getLocale()` / `useLanguage()` 交给 `Intl` 格式化。

改完语言包后运行 `pnpm i18n:fix`，它会把 key 按字母顺序排序并统一格式（不同分支新增的 key 会落在不同位置，从而减少合并冲突），然后执行和 `pnpm i18n:check` 相同的检查：各语言 key 和复数形式是否齐全、插值变量是否一致、源码引用和废弃 key。CI 会拒绝未排序的语言包。

## 装饰看板娘维护

小小蓝白的 Live2D 模型复用 MMFC 项目的现有素材，资源来源和使用授权说明位于 `public/live2d/xiaoxiaolanbai/NOTICE.txt`。她在宽度大于 768px 的页面中成功加载后常驻，只提供本地戳一戳动作和短对白；手机端完全隐藏且不请求模型，浏览器全屏期间也隐藏，不接入答疑或 AI 服务。四种语言的对白统一放在 `shared/Live2DMascot` 命名空间中。

运行库精确固定为 `l2d@2.1.1`，通过动态导入延后加载。该版本包含内联兼容脚本和 WebAssembly；若部署环境配置了 CSP，其 `script-src` 需要允许 `'wasm-unsafe-eval'` 和 `'sha256-YSrAb8iIwZP/5DKDH/s4MXKZZ7IMyUSz3G3JYyi70q0='`。升级运行库时应重新校验内联脚本哈希，本次功能不添加或调整全站 CSP。

运行 `pnpm test:e2e` 验收 1440px 桌面与 390px 手机视口，截图写入 `test-results/`，报告位于 `playwright-report/`。Windows 默认使用已安装的 Edge；其他系统先运行 `pnpm exec playwright install chromium`，也可以通过 `PLAYWRIGHT_CHANNEL` 指定浏览器。测试使用本地 API 数据和播放器替身，Live2D 使用真实模型资源。

运行时以 `loaded` 事件确认成功；加载期间保持隐藏，15 秒超时或加载失败后当前页面直接隐藏角色，不显示回退头像、提示或空白点击区。角色没有收起功能，也不使用任何头像；点击气泡只关闭对白，模型继续显示。拖动或方向键调整的位置保存在本地；读取旧存档时保留位置，忽略旧的 `collapsed` 状态。由于此版本运行库无法取消资源加载，超时任务仍由原控制器持有，待异步加载收尾后释放；不要在超时或切换页面时启动并行实例。

## 快速开始

### 环境要求

- Node.js 22（与 CI 一致）
- pnpm 10（版本固定在 `packageManager`；可用 `corepack pnpm` 调用）

### 安装依赖

```bash
pnpm install
```

### 开发模式

```bash
pnpm dev
```

访问 <http://localhost:3000> 查看应用。

### 构建生产版本

```bash
pnpm build
```

构建产物将输出到 `dist` 目录。

### 预览生产构建

```bash
pnpm preview
```

### 代码检查

```bash
pnpm lint
```

## 项目结构

```
src/
├── components/        # 可复用组件
├── pages/            # 页面组件
├── contexts/         # React Context
├── hooks/            # 自定义Hooks
├── utils/            # 工具函数
├── types/            # TypeScript类型定义
├── config/           # 配置文件
├── i18n/             # i18next 初始化
├── locales/          # 国际化语言包
├── styles/           # 样式文件
└── assets/           # 静态资源

public/               # 公共资源
├── icons/           # 图标
├── majview/         # 网页预览播放器的皮肤和音效
└── MiniGame/        # 小游戏资源

docs/
├── design/          # View / Edit 的设计、交互与控件绑定
├── analysis/        # 早期分析、交互规格、布局截图
└── changelog/       # 按日期记录的修复背景与验证
```

## 设计文档

- [设计文档索引](docs/design/README.md)：View / Edit 的边界、共同约定和阅读顺序
- [谱面预览（View）](docs/design/view.md)：架构、播放状态机、控件/手势/媒体键绑定、设置、异常与降级
- [谱面编辑器（Edit）](docs/design/edit.md)：maidata 数据模型、脏状态与自动保存、快捷键/指针绑定、与预览的契约

早期的交互规格与决策记录在 [docs/analysis/editor-interaction-spec.md](docs/analysis/editor-interaction-spec.md)，
按日期记录的修复背景在 [docs/changelog](docs/changelog/)。

## 谱面解析

`src/majview/simai.js` 是 [MajSimai](https://github.com/TeamMajdata/MajSimai) 3.0.1 的 JS 移植：`parseChart()` 复刻 `SimaiParser.ParseChart` 的 note 模型、标记与时间计算，`compileChart()` 再把它适配成 MajView 渲染器使用的模型。解析结果由 `test/fixtures/simai/` 里 MajSimai 实机生成的 golden 数据逐项校验，改完解析逻辑先跑 `pnpm test`；需要重新录制 golden 时运行 `pnpm simai:golden`（需要 .NET SDK 和 NuGet 还原）。

滑条的几何形状（箭头位置、朝向和终点箭头）在 `src/majview/generated/paths.json`，由 MajdataPlay 的 `Assets/Prefabs/Game/Slides` 生成：`pnpm majview:paths`，默认读取同级目录下的 MajdataPlay，也可以用参数或 `MAJDATAPLAY_SLIDES` 指定（例如 `node scripts/gen-majview-paths.mjs E:/MajdataPlay/Assets/Prefabs/Game/Slides`）。默认只重算已经存在文件里的形状；MajdataPlay 新增了 prefab（比如 `1v1` 用的 `Star_V_1`）时，把形状名跟在目录参数后面一起传进来。改了布局或升级了皮肤资源后重新生成并跑 `pnpm test`。

## 路由说明

- `/` - 首页
- `/login` - 登录页
- `/register` - 注册页
- `/editor` - 谱面编辑页
- `/song` - 谱面详情页
- `/events` - 活动列表页
- `/eventTag` - 活动标签页
- `/ranking` - 谱面排行榜
- `/user-ranking` - 用户排行榜
- `/user` - 用户主页
- `/user/charts` - 上传者管理谱面、共同作者及所有权转移
- `/coauthor?chartId=…&eventId=…` - 共同作者邮件确认页，需登录受邀账号
- `/transfer?chartId=…&eventId=…` - 所有权转移邮件确认页，需登录接收账号
- `/user/profile` - 用户资料页
- `/space` - 个人空间
- `/minigame` - 小游戏页

## 国际化

本项目支持以下语言：

- 中文 (zh)
- English (en)
- 日本語 (ja)
- 한국어 (ko)

翻译文件位于 `src/locales/` 目录，约定见上文「i18n 约定」。

## 开发规范

### TypeScript

项目使用严格的TypeScript配置，所有类型定义位于 `src/types/` 目录。

### 组件开发

- 使用函数式组件和Hooks
- 组件应当保持单一职责
- 复用性高的组件放在 `src/components/`
- 页面级组件放在 `src/pages/`

### 样式规范

- 使用Tailwind CSS进行样式开发
- 自定义样式放在对应的CSS文件中
- 保持样式的响应式设计

### 代码风格

项目使用ESLint进行代码规范检查。提交代码前请确保：

```bash
pnpm lint
```

没有错误和警告。

## API配置

API相关配置位于 `src/config/` 目录：

- `api.ts` - API端点配置
- `axios.ts` - Axios实例配置
- `apiRetCode.ts` - API返回码定义

## 贡献指南

欢迎提交Issue和Pull Request。

在提交PR前，请确保：

1. 代码通过ESLint检查
2. 新功能有对应的类型定义
3. 重要功能有注释说明
4. 测试功能正常运行

## 许可证

[GNU](./LICENSE)

gitattributes file is from [gitattributes/gitattributes](https://github.com/gitattributes/gitattributes/blob/master/Web.gitattributes)

## 联系方式

如有问题或建议，欢迎通过Issue反馈。

## 活动配置

活动数据来自后端的 `api/event`，由 `eventManager` 或 `administrator` 组的账号在「活动管理」页面（`/admin/events`，用户菜单里只对这两个组显示）新建、编辑和删除，时间按北京时间填写。横幅图片暂时仍放在 `public/events/` 随网站发布，`src` 填 `/events/<文件名>`，所以新活动的图片要先合并部署，再在页面上创建活动。`public/events.json` 只在 `api/event` 不可用时作为回退，不再需要修改。

把 `events.json` 一次性导入后端（纯日期按北京时间补全为当天 00:00:00 至 23:59:59.999；已存在的活动跳过，加 `--replace` 覆盖）：

```bash
MAJDATA_PASSWORD=<密码> node scripts/import-events.mjs --api https://majdata.net/api3/api --username <用户名>
```

`--dry-run` 只打印转换后的请求体。本地联调时 `--api` 用 `http://127.0.0.1:34613/api`。

活动用 `type` 和 `asset` 定义跳转目标，不再填写 `href`：

| type | asset |
| --- | --- |
| `outerLink` | 完整外部 URL |
| `eventTag` | 活动标签 ID |
| `space` | 用户空间 ID |
| `season` | 季赛歌单 ID |

`asset` 中的 ID 直接填写原文（包括中文和空格），无需 URL 编码。页面通过 `getEventHref` 统一生成跳转地址。`category` 仍用于活动分类和筛选；季赛页面通过活动自身的 `id` 定位（`/season?id=<活动 id>`），曲目从 `asset` 指向的歌单动态加载，不在活动配置中保存。
