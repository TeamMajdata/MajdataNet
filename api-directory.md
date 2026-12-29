# MajdataNet API 对齐记录

本次核对基于 `mmfcapi` 的 `dev`（`27f9a09e14410bc345234e2d440f036c211c5155`）。浏览器请求保留 `/api3` 代理前缀，以下路径为其后的后端路径。

## 成绩与平台

成绩接口与 `mmfcapi` 的 `79d40dc` 对齐，播放器使用仓库固定的 `packages/majview` 版本。部署时需保留 `/score` 的 SPA 回退和 `/api3` 反向代理，随构建发布完整的 `/majview/skin/`。

- 单曲榜、难度榜、个人成绩和 Best 50 的 `id` 指向最佳成绩，最近游玩的 `id` 指向单次成绩。旧列表缺少 ID 时不显示入口。
- `GET /api/maiscore/by-id/{scoreId}` 返回 `ScoreDetails`。最佳成绩带 `modifications`，单次成绩带顶层 `hasRecord`。最佳成绩的时间是最后一次游玩，各项最高值可能来自不同场次。单次详情使用该次游玩的时间、客户端和谱面。单次成绩可附带判定方式 `judge_style` 和 `detail`。其中 `tap`、`hold`、`slide`、`touch`、`break` 各含 15 档判定数量。这些字段不参与回放判定。
- `modifications` 按更新顺序排列，每项为 `{ play_record_id, type, hasRecord }`。按位判断 `type`，1 为 DX 达成率，2 为 Classic 达成率，4 为 DX 分数，8 为连击状态，16 为首次记录。迁移后可能没有首次标志或整个数组为空。历史列表按页查当前 6 条的单次详情，校验玩家和难度哈希，未选中回放时不下载输入。
- `GET /api/maiscore/{scoreId}/record` 仅接受单次成绩 ID。MajView 使用 `/api3/api` 前缀，校验响应中的 `play_record_id` 并读取 `playback_record`。数据缺失、版本不支持或帧序列无效时显示错误并允许重试，回放失败不会切换到自动演奏。
- 两个成绩提交接口均可在顶层附加 `playback_record`，类型复用 `@majdata/majview/replay` 的 `PlaybackRecord`。省略或传 `null` 时只提交成绩。录制对象使用蛇形字段名，包含整局版本 `version: 1`、判定设置 `settings`、逐帧时钟 `frames` 和输入事件 `records`。
- `settings.spawn_leads` 按谱面 HS 记录加载时计算的入池提前量，同一倍率共享一项。`pool_capacities` 仅在音符池容量偏离桌面默认值时提供，`unfold_slides` 标记关闭滑轨折叠的情况。这些设置决定同一帧内的输入处理顺序。
- 每个判定帧包含独立的 `time` 和 `delta`，单位为秒。输入按 `frame_index` 和同帧内的处理顺序排列。每条事件包含 `input_id` 和 `state`，其中 0 表示松开、1 表示点击、2 表示保持按住且不触发点击。仅点击可有映射时刻 `press_time`。当 `settings.input_timestamp_judge` 为 `false` 或点击没有映射时刻时，玩家的点击使用处理帧时间判定。

| 返回位置 | 前端类型 | `userAgent` 的来源 |
| --- | --- | --- |
| 单曲榜 `scores[][]`、难度榜 `scores[]` | `ChartScore` | 最近一次刷新任意最佳值的请求 |
| `GET /api/account/scores`、个人 rating 的 `best[]` | `Score` | 与排行榜相同，可能早于 `timestamp` |
| `GET /api/account/recent` | `RecentPlayedData` | 该次游玩的请求 |

两条成绩提交路径都从 HTTP 请求头读取 `User-Agent`。请求体无需传入该字段。旧数据可为 `null`，旧版响应可能省略此字段。
单曲排行榜根据每条成绩的 `userAgent` 标记移动端。Android 和 iOS 共用 [Lucide Tablet Smartphone](https://lucide.dev/icons/tablet-smartphone) 图标，悬停和读屏可区分平台。图标位于连击状态左侧，桌面和未知平台保留空位。许可见 [platform-icons.txt](public/platform-icons.txt)。

## 补充端点

以下路径在 `src/config/api.ts` 定义，供页面按需调用。

| 操作 | 路径 | 请求或返回类型 |
| --- | --- | --- |
| 提交成绩 | POST `/api/maiscore/level/{levelHash}`、POST `/api/maichart/{chartId}/score` | 按难度哈希提交 `LevelScoreRequest` 返回 `LevelScoreResponse`（`{ id, play_record_id }`），按谱面提交 `ChartScoreRequest` 成功时响应体为空 |
| 成绩汇总 | GET `/api/maiscore/sum/chart/by-id/{chartId}`、`by-hash/{hash}`；GET `/api/maiscore/sum/user/by-id/{userId}`、`by-username/{username}` | 谱面返回 `ScoreSumResponse`，玩家返回 `ScoreData` |
| 游玩热力图 | GET `/api/maiscore/history/heatmap?userId=…&days=365` | `PlayHistoryHeatmap` |
| 谱面与推荐 | GET `/api/maichart/{chartId}/info`、`/api/maichart/changes?from=…&to=…`、`/api/recommend/song?hash=…&limit=20` | 分别返回 `OnlineChartInfo`、`ChartChangesResponse`、`OnlineMaiChart[]` |
| 消息 | GET `/api/messages?limit=20&before=…`、PUT `/api/messages/{messageId}/read` | 列表返回 `OnlineMessage[]`，已读回执无请求体，成功返回 204 |
| 发送消息 | POST `/api/messages/private/{recipientId}`、`/api/admin/messages/broadcast`、`/api/admin/messages/notifications/{recipientId}` | `SendMessageRequest`，返回 `OnlineMessage` |
| 管理查询 | GET `/api/admin/users/{username}/groups`、`/api/admin/event/applications/{applicationId}` | 分别返回 `UserGroupsInfo`、`EventApplication` |
| 会话与服务器 | GET `/api/account/sessions`、`/api/info`、`/api/Ping` | 分别返回 `SessionInfo[]`、`ServerInfo`、`ApiStatus` |

## 共同作者与所有权

前后端上线时先部署支持共同作者的 API 和前端静态文件，再发送邀请。网站必须像 `/qrauth` 一样，将 `/coauthor` 和 `/transfer` 深链接回退到 SPA 的 `index.html`，保留 `/api3` 的反向代理。

- 管理卡片从 `GET /api/maichart/{chartId}/coauthors` 读取关系，在其下用 `GET search?q=...` 搜用户名，核对搜索结果中的头像、昵称、唯一用户名和账号 ID，不加载个人简介。仅本人上传列表使用管理卡片。
- 邀请用 `POST coauthors`，重发用 `POST coauthors/{eventId}/resend`。撤回和移除用 `DELETE coauthors/{eventId}?status=Pending|Accepted`。所有写操作携带 Cookie 和对应私有 GET 响应中 csrfToken 的 `RequestVerificationToken` 请求头。
- 邮件地址栏的 `#ticket` 只在内存保留，登录回跳不带票据。确认页面读取 `GET coauthors/{eventId}`，手动决定时调用 `POST coauthors/{eventId}/decision`。若刷新丢失票据，请从邮件重新进入。
- 谱面详情使用 summary 的 `coauthors` 公开资料。个人主页用 `search=author:用户名` 和 `/api/maiscore/sum/chart/by-author/{username}` 统计上传及已接受的合作作品，管理页仍按 `uploader:` 查询。

- 所有权转移使用独立路径 `/api/maichart/{chartId}/transfer`。GET 查看现有申请和防伪令牌，子路径 `search` 查询接收人，POST 提交 `userId` 和 `keepOriginalOwnerAsCoauthor`。默认完全交接，勾选后原上传者保留共同作者署名。
- 受邀账号通过 `GET transfer/{eventId}` 查看交接条件，手动确认或拒绝才 POST 到 `transfer/{eventId}/decision`。重发用 `POST transfer/{eventId}/resend`，撤回用 `DELETE transfer/{eventId}`。转移和共同作者的邮件凭证不可互用。
- 接收后清除待确认的共同作者邀请及新上传者的重复署名，其他已接受署名保留。若无法保留原上传者署名，服务端返回 409 和业务码 40002，不会挤掉其他作者。

## 认证

| 操作 | 方法及路径 | 请求 | 返回及页面行为 |
| --- | --- | --- | --- |
| 注册验证码 | POST `/api/challenge/email` | FormData：`email` | 返回字符串 `challengeKey`，邮件发送 8 位数字验证码，有效期 5 分钟 |
| 注册 | POST `/api/account/register` | FormData：`username`、`nickname`、`email`、`password`、`challengeKey`、`challengeCode`、`cf-turnstile-response` | 返回用户资料；账号已激活，页面转到登录 |
| 登录 | POST `/api/account/Login` | FormData：`username`（也可填邮箱）、`password`、`rememberMe` | 设置会话 Cookie，刷新当前用户资料，保留站内回跳路径 |
| 请求重置密码 | POST `/api/account/password-reset/request?email=...` | 邮箱在查询参数中，无请求体 | 返回字符串 `challengeKey`；未知邮箱也返回字符串，前端统一提示 |
| 确认重置密码 | POST `/api/account/password-reset/confirm` | FormData：`email`、`newPassword`、`challengeKey`、`challengeCode` | 可返回空响应；旧会话全部失效，页面转到登录 |
| 登出 | POST `/api/account/logout` | 会话 Cookie | 当前会话失效 |

密码继续按现有协议发送 MD5。用户名最多 24 位，仅支持 ASCII 字母、数字、下划线与连字符。
更换邮箱后清除 challenge；页面处理超时、重发等待、限流和网络错误。
注册接口在检查验证码之后才校验人机验证、账号唯一性等条件，因此提交失败后要求重新获取验证码。
废弃的 `/account/verify`、`/account/forget` 不再被调用。旧 `?otp=` 链接显示迁移提示。

## 用户资料

- GET `/api/account/profile`：当前用户资料；GET `/api/account/profile?username=...`：公开资料。
- 字段：`id`、`username`、`nickname`、`email`、`introduction`、`avatarId`、`joinDate`。其他用户的 `email` 为 null。
- POST `/api/account/profile`：FormData，可提交 `nickname`、`introduction`、`avatar`，返回更新后的资料。
- GET `/api/avatar/{avatarId}`：头像，前端只用这一个接口（`UserAvatar` 组件 / `useAvatarUrl`）。已知 `avatarId` 时直接使用、不发请求：资料对象自带 `avatarId`；总分榜（`/api/maiscore/sum/...` 的 `players[].player`）、季赛榜（`/api/maiscore/leaderboard/period` 每条的 `player`）和评论（`authorProfile`）附带精简资料 `UserBrief` = `{ id, username, nickname, avatarId }`（未上传头像时 `avatarId` 为 `default`，`nickname` 可能为空串；账号已删除或评论为占位符时为 null）；单曲排行榜 `scores[][].player` 的 `id`、`avatarId` 也已填充。只有谱面上传者（谱面响应不带资料）以及上述资料为 null 或缺失时，才按用户名读 GET `/api/account/profile?username=...` 取 `avatarId`，同名只请求一次并与个人空间共用缓存；用户不存在或无用户名时用 `default`。这些榜单和评论仍显示用户名，不换成昵称。`/api/account/icon?username=...` 仅留给 MajdataPlay，前端不再调用。
- 头像和简介上传后刷新资料，避免旧头像缓存；昵称用于显示，用户名继续用于链接、归属判断和 API 查询。
- GET `/api/account/recent?username=...` 的已有调用协议保持兼容；GET `/api/account/scores` 的每条成绩增加 `levelHash`（见下文「按 level hash 存储成绩」）。

## 排行、收藏与评论

| 功能 | 对齐结果 |
| --- | --- |
| 全站总分榜 | 改用 GET `/api/maiscore/sum/all?page=0&pageSize=...` |
| 上传者榜 | 改用 GET `/api/maiscore/sum/chart/by-uploader/{uploader}?page=0&pageSize=...`（`uploader` 作为路径段转义）；旧 `/api/stats/score-sums` 已废弃 |
| 单曲排行榜/成绩卡排名 | 单曲排行榜用 GET `/api/maiscore/leaderboard/chart/by-id/{chartId}`，响应为 `{ hash, levelHashes, scores }`；成绩卡排名在成绩带 `levelHash` 时用 GET `/api/maiscore/leaderboard/chart/by-level/{levelHash}`，否则退回 `by-id`；旧 GET `/api/maichart/{chartId}/score` 已废弃 |
| 季赛榜 | 改用 POST `/api/maiscore/leaderboard/period`，请求体用 `songIds`（谱面 Id 数组）；旧 POST `/api/playhistory/ranking` 已废弃 |
| 总分返回值 | 从旧数组和 `dxAccSum` 改为 `{ geneTime, players: [{ userId, username, acc: { dx, classic }, player }] }`，`player` 为 `UserBrief \| null` |
| 收藏歌单列表 | GET `/api/account/favorite/collection/list` 返回 `songHashs`，卡片的 `count` 从数组长度计算 |
| 谱面投票 | PUT `/api/maichart/{chartId}/vote`，JSON `{ value: 1 \| 0 \| -1 }`，返回 `{ score, upvotes, downvotes, myVote }`；旧的 like/dislike Form 接口只保留给游戏客户端 |
| 列表计数 | GET `/api/maichart/{chartId}/interactsum` 返回 `{ chartId, plays, score, upvotes, downvotes, comments, myVote }`；列表一页用 POST `/api/maichart/interactsum`（请求体为 ID 数组）一次取回 |
| 评论 | GET `/api/maichart/{chartId}/comments?sort=best\|top\|new\|old\|controversial&page=N` 分页读取线程；POST 同路径 JSON `{ body, parentId? }` 发表；GET/PATCH/DELETE `/api/comment/{id}` 读永久链接、编辑、删除（有回复变占位符，否则物理删除）；PUT `/api/comment/{id}/vote` 投票 |
| 评论历史 | GET `/api/account/comments?username=...&sort=new\|top&page=N`，个人空间展示 |
| 管理员 | 前端读取 GET `/api/account/session` 的 `groups` 判断当前会话是否有管理员权限，管理员可移除任何评论 |
| 单曲排行榜 | `player` 的昵称、头像信息用于显示，用户名用于个人空间链接 |

已核对仍兼容的接口：谱面搜索/排序/详情及文件下载、上传及哈希检查、删除、标签更新、歌单创建/删除、收藏/取消收藏、最近游玩数据、机台扫码授权。列表排序新增 `hotp`（热门）与 `topp`（分数），`likep` 不再使用。歌单修改、曲目增删和季赛榜请求已按下文改为谱面 Id。

## 按 level hash 存储成绩（TeamMajdata/mmfcapi#44）

后端改为按各难度 inote 的 SHA-256（level hash）存成绩，按谱面 Id（`MaiChart.Id`）存互动、投票、评论和歌单，契约见后端仓库 `docs/level-hash.md`。前端只使用后端返回的 level hash，不自己计算。

| 功能 | 接口 | 前端的谱面 Id / level hash 来源 |
| --- | --- | --- |
| 单曲排行榜 | GET `/api/maiscore/leaderboard/chart/by-id/{chartId}`，响应 `{ hash, levelHashes, scores }`；`levelHashes` 固定 7 项，`scores` 仍为 8 项 | 谱面页 URL 的 `id` |
| 成绩卡排名 | GET `/api/maiscore/leaderboard/chart/by-level/{levelHash}`，响应 `{ levelHash, scores }`；没有合法 `levelHash`（迁移未完成的旧成绩、最近游玩卡片）时退回 `by-id` | `/api/account/scores` 每条成绩的 `levelHash`；退回时用 `chartInfo.id` |
| 季赛榜及单曲明细 | POST `/api/maiscore/leaderboard/period`，`songIds` 代替 `songHashes` | 季赛歌单 `songlist` 的 `items`（谱面 Id 数组） |
| 歌单增删曲目 | 先 GET `songlist` 取当前 `items`，本地增删后 PUT `/api/collection/{id}/modify` 提交完整 `items`；原 POST `/api/collection/{id}/diff` 已移除。是否已收录仍按 `hashlist` 返回的 hash 判断 | 谱面页的谱面 Id |
| 歌单管理保存 | PUT `/api/collection/{id}/modify`（原为 POST），`items` 为谱面 Id 数组，整体替换并按请求顺序保存 | 原有曲目取 `songlist` 的 `items`，新增曲目取搜索结果的 `id`，不再为取 hash 请求 `summary` |
| 歌单曲目展示 | GET `/api/collection/{id}/songlist` 的 `items` 为谱面 Id 数组（歌单顺序）；POST `/api/maichart/info`（请求体为 Id 数组）一次取回元信息，按 `items` 的顺序显示，空歌单不请求 | `songlist` 的 `items` |

`hashlist`、`favorite/collection/list` 的响应不变；`songlist` 的 `items` 后来改为谱面 Id 数组（见上表）。成绩页从 `GET /api/maichart/{chartId}/info` 的 `levelHashes` 查找游玩难度，歌单页读取批量 `POST /api/maichart/info` 的 `metadata`。按谱面查成绩总和的 `/api/maiscore/sum/chart/by-id/{chartId}` 前端目前没有调用点。前端没有提交成绩的地方，`POST /api/maiscore/level/{levelHash}`（请求体须带 `chartId`）只供游戏客户端使用。

## 需要后端修复的阻碍

以下是目标提交本身的问题，前端未通过修改查询含义、吞掉失败或重复写入来绕过：

1. ~~`src/WebApplication2/Controllers/StatisticsController.cs:34`：`page` 限制为至少 1，但默认值为 0，且服务按 `Skip(page * pageSize)` 做零起点分页。~~ 已解决：上传者榜已改用 `/api/maiscore/sum/chart/by-uploader/{uploader}`，该接口允许 `page >= 0`。
2. `src/WebApplication2/Controllers/MaiChartApi/InteractController.cs:175`：评论/回复分支声明 `newInteract` 后没有接收 `AddCommentAsync` / `ReplyCommentAsync` 的返回值，写入后仍检查 null 并返回 400。应接收返回值并据此判断结果，否则用户可能因错误提示重复提交。
3. `src/WebApplication2/Controllers/AccountApi/AccountController.cs:218`：旧的待激活账号登录仍发送激活链接，但 `GET /account/verify` 已移除。前端提示旧账号联系管理员；需要后端提供旧账户迁移或新的激活流程。
4. `src/WebApplication2/Controllers/CollectionController.cs:209`：空字符串描述被 `SetIf(!string.IsNullOrEmpty(...))` 忽略，现有歌单不能清空描述。需要将“未传字段”与“传入空字符串”区分。资料简介也有相同限制，前端继续禁止空简介提交。

## 验证

- `pnpm build`：类型检查和生产构建。
- `pnpm i18n:check`：中文、英文、日文、韩文键值一致性。
- `NODE_OPTIONS=--no-experimental-webstorage pnpm test`：当前机器使用 Node 26，需要关闭 Node 自带的 Web Storage，避免与 jsdom 的 localStorage 冲突。
- 本次共 88 项测试通过；修改的 TypeScript/React 文件 lint 通过。全仓 `pnpm lint` 仍有未修改文件中的 17 个既有错误（静态 Workbox 文件的规则引用、旧类型中的 any、既有 Fast Refresh 导出限制）。
- 新增测试覆盖验证码注册/重置、字段与请求方法、验证码过期和重发、邮箱变更、错误响应、头像/简介/昵称提交、排行榜结构和收藏计数。
- 浏览器检查使用隔离会话和模拟 API；没有向线上发送注册、邮件、改密或资料更新请求。真实 SMTP、Cloudflare 和后端数据库联调仍需部署环境验证。
