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

运行 `pnpm test:e2e` 验收 1440px 桌面与 390px 手机视口，截图写入 `test-results/`，报告位于 `playwright-report/`。Windows 默认使用已安装的 Edge；其他系统先运行 `pnpm exec playwright install chromium`，也可以通过 `PLAYWRIGHT_CHANNEL` 指定浏览器。播放器回归测试使用本地谱面和音频驱动真实的 MajView，Live2D 使用真实模型资源。

运行时以 `loaded` 事件确认成功；加载期间保持隐藏，15 秒超时或加载失败后当前页面直接隐藏角色，不显示回退头像、提示或空白点击区。角色没有收起功能，也不使用任何头像；点击气泡只关闭对白，模型继续显示。拖动或方向键调整的位置保存在本地；读取旧存档时保留位置，忽略旧的 `collapsed` 状态。由于此版本运行库无法取消资源加载，超时任务仍由原控制器持有，待异步加载收尾后释放；不要在超时或切换页面时启动并行实例。

## 快速开始

### 环境要求

- Node.js 22.12+（CI 使用 22）
- pnpm 10（与 CI 一致）

### 安装依赖

播放器 [MajdataView-js](packages/majview/README.md) 是 Git 子模块。首次克隆可使用 `git clone --recurse-submodules <MajdataNet 仓库地址>`。已有工作区、切换分支或部署拉取新提交后，在安装依赖前执行以下命令。

```bash
git submodule update --init --recursive
pnpm install --frozen-lockfile
```

子模块地址 `../MajdataView-js` 相对于父仓库的远端解析。在线仓库应位于同一组织。使用 fork 时，可先执行 `git config submodule.packages/majview.url <播放器仓库地址>` 指定其他来源。只有需要用 .gitmodules 覆盖本地来源时才运行 `git submodule sync --recursive`。服务器上的 `pull_majnet.sh` 也需要在更新主仓库后检出匹配的子模块提交。

若使用同级的本地仓库，可在 MajdataNet 根目录指定可信的本地来源。以下授权只针对本次子模块检出。

```bash
git config submodule.packages/majview.url "$(cd ../MajdataView-js && pwd)"
git -c protocol.file.allow=always submodule update --init packages/majview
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

packages/
└── majview/         # MajdataView-js 子模块，含 React 播放器、引擎、测试和默认皮肤

public/               # 公共资源
├── icons/           # 图标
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

## 播放器开发

`@majdata/majview` 由 pnpm workspace 链接到 `packages/majview`。站点的 `src/components/song/MajView.tsx` 注入翻译、倍速菜单和日志。歌曲页、成绩回放和编辑器共用此入口。Vite 开发服务器和生产包继续提供 `/majview/skin/`，资源来自子模块，无需手工复制。

默认皮肤由 MajdataPlay 格式的 PNG 目录打包生成。更换皮肤时按[播放器维护说明](packages/majview/README.md#维护)更新子模块中的 `skin/atlas.json` 和所有 `atlas-*.webp`。浏览器和部署服务器无需访问原始目录。

1. 在播放器仓库的分支上修改源码，运行 `pnpm test` 和 `pnpm build` 后先提交并推送播放器。子模块通常处于 detached HEAD，直接在其中开发前先创建分支。
2. 在 MajdataNet 检出需要的版本，运行 `git -C packages/majview fetch origin` 和 `git -C packages/majview checkout <提交或标签>`。依赖变化时运行 `pnpm install` 更新根锁文件。
3. 运行 `pnpm lint`、`pnpm i18n:check`、`pnpm test`、`pnpm build`。播放器回归可使用 `pnpm test:e2e majview.spec.ts score-history.spec.ts editor-audio-first.spec.ts`。将子模块指针及必要的锁文件和宿主调整一起提交。部署固定到父仓库记录的提交。

## 最佳成绩历史与回放

单曲排行榜、个人成绩和个人空间的 Best 50 提供历史入口。每条刷新记录都展示该局的实际成绩，箭头标出刷新的指标。可以筛选有回放的场次。个人空间的最近游玩每页展示 9 局，可从最近 30 天内的游玩记录直接查看单次成绩和回放，包括没有刷新最佳的游玩。

个人成绩和最近游玩的卡片在鼠标悬停或键盘焦点进入时显示封面上的「历史」「详情」或「回放」入口。触屏设备上入口始终可见。

`/score?id=<成绩 ID>` 支持匿名访问和分享。最佳成绩按更新顺序倒序分页，可用 `replays=1` 只看有回放的记录，`page` 从 1 开始。单次成绩按该局的 `levelHash` 匹配原谱面难度，只有已上传回放且能匹配时才加载播放器。

播放器使用谱面文本、难度和本局的 `playback_record` 逐音符重算。录制对象包括实际生效的判定设置、每次判定更新的音乐时刻与帧时长、按处理顺序排列的输入。播放器下方仅显示触区和外键图例。点击可按映射后的按下时刻判定，映射缺失或时间戳判定关闭时使用处理帧。网页的播放倍速和渲染帧率不影响分数。

播放器不接收已上传的成绩和判定分布。成绩卡在重算完成后独立比较 DX 分数、连击状态和两种达成率。只有结果不一致时，侧栏才显示提示和有差异的项目。达成率使用完整精度比较，通常显示四位小数。若四位小数会掩盖差异，对照表会展开原值和重算值。

单次成绩下方的「判定详情」按 Tap、Hold、Slide、Touch、Break 列出五档判定数量、合计和 DX 分数计算式。Critical 数量在主表显示。点击音符类型可展开 Fast、Late 各档明细，并分别查看 Miss 和 Too Fast 的次数。TouchHold 计入 Hold，绝赞优先计入 Break，Too Fast 在汇总中计入 Miss。即使没有回放，也能查看已上传的判定记录。

回放重算完成后，可用「记录」「重算」页签切换数据，展开的音符类型保持不变。旧成绩没有上传判定明细时默认显示重算结果。切换页签不会重新播放或改变上方的原成绩。

「散点图」使用回放重算的逐音符误差。横轴以 `mm:ss` 显示音符起点的谱面时间，每 30 秒一个刻度。谱面有负时间音符时会突出显示 `00:00` 刻度线。纵轴是判定使用的点击时刻减去判定目标时刻，早按为负、晚按为正，标出 0 和 ±16、±33、±50、±100、±150 ms。悬停或点按散点可查看精确到毫秒的谱面时间和判定误差。

散点按音符最终判定着色，与判定详情表头共用配色。Critical 为金色，Perfect 为橙色，Great 为粉色，Good 为绿色。点击图例可单独隐藏或恢复任一档的散点。切换页签会保留筛选，判定详情仍按全部音符统计。

散点位置只取实际命中的 Tap（含单独判定的星星头）和 Hold 头判。长按中途松手导致降级时，颜色随最终判定变化，位置仍取头判误差。Touch、TouchHold、Slide 路径、地雷和漏按的头判不产生散点。只有上传的汇总记录时，页面只显示「判定详情」。

成绩页的下载管理器入口固定在右下角。向下滚动时，入口上方会出现「返回顶部」。回到页顶后该按钮自动隐藏。

使用 `pnpm test:e2e score-history.spec.ts` 可离线验证各入口和播放行为。测试使用子模块的合成输入、本地短音效和真实的 MajView 播放器。接口细节见 [成绩与平台](api-directory.md#成绩与平台)。

## 谱面解析

`@majdata/majview/simai` 是 [MajSimai](https://github.com/TeamMajdata/MajSimai) 3.0.1 的 JS 移植。根目录的 `pnpm test` 会一起运行子模块的引擎单测和 golden 校验。`pnpm simai:golden` 通过 .NET 10 SDK 重新生成参考数据，详见[测试样本说明](packages/majview/test/fixtures/simai/README.md)。

`pnpm majview:paths` 从同级 MajdataPlay 的 `Assets/Prefabs/Game/Slides` 生成 `packages/majview/src/core/generated/paths.json`。也可以设置 `MAJDATAPLAY_SLIDES` 或向命令传入预制件目录，在目录参数后追加新形状名。两个生成命令都会写入子模块，按上面的顺序提交。

## 路由说明

- `/` - 首页
- `/login` - 登录页
- `/register` - 注册页
- `/editor` - 谱面编辑页
- `/song` - 谱面详情页
- `/score?id=…` - 最佳成绩历史或单次成绩与回放
- `/user/scores` - 个人成绩
- `/events` - 活动列表页
- `/eventTag` - 活动标签页
- `/ranking` - 谱面排行榜
- `/user-ranking` - 用户排行榜
- `/user` - 用户主页
- `/user/charts` - 上传者管理谱面、共同作者及所有权转移
- `/user/event-applications` - 活动主办方提交、修改、撤回活动申请
- `/admin` - 管理后台（活动、活动申请审核、身份组、账号），仅管理员可用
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

## 身份组与管理后台

账号的身份组由后端的 `GET api/account/session` 返回（`groups`），网页据此决定显示哪些入口；真正的权限检查在后端，网页的判断只是为了不显示用不了的页面。

| 身份组 | 能做什么 | 入口 |
| --- | --- | --- |
| `administrator`（管理员） | 管理所有账号和身份组，直接发布、修改、删除活动，审核活动申请；属于所有身份组 | 用户菜单「管理后台」→ `/admin` |
| `eventOrganizer`（活动主办方） | 上传活动横幅，提交新建或修改活动的申请，批准后才发布 | 用户菜单「活动申请」→ `/user/event-applications` |

管理后台（`src/pages/admin/`）由 `AdminLayout` 统一检查管理员身份并提供页签，子页面只负责内容：

| 页面 | 地址 | 说明 |
| --- | --- | --- |
| 活动 | `/admin/events` | 新建、编辑、删除活动 |
| 活动申请 | `/admin/event-applications` | 批准或驳回主办方的申请，可附备注；修改申请会列出相对当前活动的改动；页签上显示待审批数量，`?status=` 选择状态 |
| 身份组 | `/admin/groups` | 每个组的说明和成员，按用户名加入或移出 |
| 账号 | `/admin/users?username=…` | 按用户名精确查找；修改资料、重置密码、调整身份组、封禁（可设原因和时长）与解封、创建账号 |

约定：

- 后端只按用户名精确查找账号，没有按昵称搜索的接口。
- 管理员不能把自己移出管理员组，也不能封禁自己（后端同样拒绝）。
- 后端把身份组存成位标志，管理员的所有位都是 1，所以管理员属于每一个身份组：它的 `groups` 里列着全部组名，每个组的成员里也有全部管理员。网页上管理员只显示「管理员」标签，用户菜单里不显示「活动申请」；管理员不能单独移出其他组，取消管理员身份会同时移出所有组（`src/utils/userGroups.ts`）。
- 管理员创建账号、重置密码时，密码和注册、登录一样先取 MD5 再提交，账号才能用这个密码登录。
- 新增身份组时：在 `src/types/user.ts` 的 `UserGroup`、`src/types/admin.ts` 的 `USER_GROUPS`、`src/utils/userGroups.ts` 的文案 key 和四个语言包的 `shared/UserGroups` 里各加一项。网页不认识的组会原样显示组名。

## 活动配置

活动数据来自后端的 `api/event`，由 `administrator` 组的账号在「活动管理」页面（`/admin/events`，用户菜单里只对管理员显示）新建、编辑和删除，时间按北京时间填写。横幅图片在编辑弹窗里直接上传（PNG、JPEG、WebP、GIF 或 BMP，不超过 10 MB），后端转成 WebP 存到对象存储，活动只保存图片的 key（`imageKey`），页面通过 `api/eventimage/<imageKey>` 读取，不需要再把图片提交到仓库。

`public/events.json` 和 `public/events/` 不再被网站读取，只作为旧数据的迁移来源：后端仓库的 `scripts/MigrateLegacyData.cs` 用 `--events-dir <本仓库的 public 目录>` 一次把其中的活动导入数据库、把图片上传到对象存储（见后端 `docs/level-hash.md`）。线上迁移完成后可以删除，只需保留原创曲页（`/eventTag?id=Original`）用的 `public/events/thumb/original.webp`。

活动用 `type` 和 `asset` 定义跳转目标，不再填写 `href`：

| type | asset |
| --- | --- |
| `outerLink` | 完整外部 URL |
| `eventTag` | 活动标签 ID |
| `space` | 用户空间 ID |
| `season` | 季赛歌单 ID |

`asset` 中的 ID 直接填写原文（包括中文和空格），无需 URL 编码。页面通过 `getEventHref` 统一生成跳转地址。`category` 仍用于活动分类和筛选；季赛页面通过活动自身的 `id` 定位（`/season?id=<活动 id>`），曲目从 `asset` 指向的歌单动态加载，不在活动配置中保存。
