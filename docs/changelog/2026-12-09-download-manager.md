# 下载管理器：不再每次弹格式窗

日期：2026-12-09
分支：`main`

## 背景

以前点「下载」会先弹一个只问一句话的格式选择框（ZIP / ADX），选完才真正开始下载；下载过程只有一条
toast，切页面后 toast 里的任务就找不回来了，也没法在中途取消或重试。想接着下载另一首时，还得再选一次格式。

现在把「选格式」和「看进度」都收进一个全局的下载管理器：点下载直接把任务交给它，按钮旁边飞一个小封面
到浮动入口，入口在下载时转圈；管理器本身由 App 根部渲染，切页面不丢状态。

## 交互

| 场景 | 行为 |
| --- | --- |
| 点谱面页 / 卡片上的下载 | 不弹窗，任务立即进管理器，封面从按钮飞向右侧浮动入口 |
| 浮动入口 | 在「回到顶部」正上方；有任务下载时图标转圈，角标显示进行中的数量，有失败任务时角标变红 |
| 打开管理器 | 列出进行中和已结束的谱面：封面、标题、格式、进度条、音频/背景/谱面/视频四个文件的状态 |
| 选择格式 | 弹窗顶部的 ZIP / ADX 分段选择；写入 `localStorage.DownloadType`，之后所有新下载都用它 |
| 取消 / 重试 / 移除 | 进行中的可取消（abort 掉请求），失败或取消的可重试，已结束的可单条移除或一键清除 |
| 切页面 | 任务、进度、弹窗开合都由模块级 store 保存，路由切换不重置 |

## 实现

| 位置 | 改动 |
| --- | --- |
| `src/utils/downloadManager.ts` | 新增：模块级状态 + `useSyncExternalStore` 订阅；任务列表、格式、弹窗开关、飞行动画；执行器通过 `registerDownloadTaskRunner` 注册进来，避免循环依赖 |
| `src/utils/download.ts` | 由 `download.tsx` 改名；不再自己弹窗和发 toast，只负责并发抓 4 个文件、打包、触发浏览器保存，进度回调给管理器 |
| `src/components/download/DownloadManagerButton.tsx` | 右侧浮动入口（旋转图标、数量/失败角标、“被砸中”的弹跳） |
| `src/components/download/DownloadManagerModal.tsx` | 全局弹窗：格式选择 + 任务行（进度、文件状态、操作） |
| `src/components/download/DownloadManagerHost.tsx` | App 根部宿主：弹窗 + 飞入动画层（portal 到 body） |
| `src/App.tsx` | 在 `<Router>` 内、路由外面挂 `DownloadManagerHost`，切页面不卸载 |
| `src/components/layout/FloatingButtons.tsx` | 在「回到顶部」上方加下载管理器入口；按钮外观抽到 `floatingButtonStyles.ts` |
| `src/pages/SongPage.tsx`、`src/components/song/SongCard.tsx` | 改为调用 `requestDownload()`，并传按钮位置给飞入动画 |
| 删除 | `downloadFormat.tsx`、`DownloadFormatDialog.tsx`、`DownloadToast.tsx` 及其单测；`shared/DownloadFormatDialog` 语言包 |

细节：

- 弹窗只保留必要信息：格式说明、空状态提示都去掉了，没有任务时标题下也不显示副标题。
- 入口只在 `FloatingButtons` 里渲染一份。宿主不再补“兜底入口”：之前给没有浮动按钮的页面补过一个，
  懒加载页面首帧找不到页面入口就会留下兜底按钮，结果右侧出现两个下载按钮。
- 编辑器（`/editor`）是整屏工作区，整条路由都不渲染浮动按钮（下载管理器 + 回到顶部）；按 `pathname`
  判断而不是等页面挂载，所以从谱面页点「在 Edit 中打开」、编辑器包还在加载时也不会残留上一页的按钮。
- 同一首歌正在下载时重复点击不会新建任务，只让图标跳一下；已结束后再点会用新记录顶掉旧记录。
- 已结束的任务最多保留 20 条，再多从最旧的开始丢；进行中的永远保留。
- 必需文件失败会 abort 掉其余请求并把任务标成失败；用户取消则标成已取消，随后 rejected 的请求不会把它改回失败。
- 文件名统一用去掉富文本标签的标题（之前详情页会把 `<color=...>` 之类的标签带进文件名）。
- blob URL 在触发保存 30 秒后 `revokeObjectURL`，不再一直挂着。

## 验证

- `pnpm lint`、`tsc -b`、`pnpm test`（64 个文件、503 个用例）、`pnpm build` 通过。
- 新增 `test/utils/downloadManager.test.ts`（任务生命周期、去重、格式、取消/重试、清理）、
  `test/components/download/DownloadManagerModal.test.tsx`（空状态、格式切换、取消）与
  `test/components/download/DownloadManagerHost.test.tsx`（宿主不再重复渲染入口）。
- 浏览器实测（Vite dev server + Chrome）：点卡片下载后飞入动画持续约 0.6 s（41 ms 起飞、645 ms 消失），
  落点是浮动入口中心；下载中图标为 `animate-spin`；在详情页下载后切到首页，管理器里任务和进度仍在；
  ADX 格式下载出的文件是 `.adx`，解开后仍是 `track.mp3` / `bg.jpg` / `maidata.txt`。

## 注意

- Windows 上 `pnpm build` 可能报 `esbuild ... remove C:\Users\...\Temp\esbuild-xxx: Access is denied`，是本机
  杀软/句柄锁住临时文件的问题，和这次改动无关；把 `TMP`/`TEMP` 指到仓库内目录后可以正常出包。
- `shared/Download.Done` 等旧文案仍在使用（任务行状态和文件标签），只删除了格式弹窗专属的文案。
- 管理器弹窗没有自己做焦点陷阱，沿用全站 `Modal` 的既有行为（Esc、点遮罩关闭）。
