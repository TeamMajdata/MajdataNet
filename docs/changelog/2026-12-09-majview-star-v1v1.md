# MajView 补上 `1v1`（同起终点的 V）滑条形状

日期：2026-12-09
分支：`main`

## 背景

MajdataPlay 给「从一条线出去、再回到同一条线」的 V 滑条准备了专门的 prefab
`Assets/Prefabs/Game/Slides/Star_V_1.prefab`（21 个子节点 = 20 根滑条 + 终点箭头）。

我们的 `src/majview/generated/paths.json` 里一直没有它：`scripts/gen-majview-paths.mjs` 只重算
**已经存在于 JSON 里的形状名**，所以后来才有的 prefab 永远不会被带进来。结果
`slideShape(1, 'v', 1)` 找不到数据抛 `Invalid slide 1v1`，整条滑条（连同星星头）在谱面里被丢掉 ——
`1v1`、`2v2` … `8v8` 全都不可见。

## 前端改动

| 位置 | 改动 |
| --- | --- |
| `scripts/gen-majview-paths.mjs` | 目录参数后面可以追加形状名，用于把 JSON 里还没有的 prefab 加进来（仍然保留原有顺序，已存在的形状不受影响） |
| `src/majview/generated/paths.json` | 重新生成：只新增 `Star_V_1`（41 → 42 个形状，其余形状的值逐字节未变） |
| `test/majview/geometry.test.ts` | 「能解析所有 slide 标记」里加上 `1v1`；新增「同起终点的 V 在 8 条线上都可用」：`paths.json` 必须有 `Star_V_1`，每条线 `nvn` 解析出 20 根滑条、首尾都贴该线、路径穿过圆心（最小半径 < 40） |
| `README.md` | 生成命令补上「本地 MajdataPlay 目录参数」和「新 prefab 要跟着参数传」的说明 |

## 验证

- `node` 里直接 `compileChart` 一份 `&inote_5=(120){4}1v1[8:1],`：滑条段 `mark: 'v'`、
  `bars: 20`、`just` 有值、`warnings: 0`（修改前整个难度被判成空谱面）。
- 几何：`1v1` 首根滑条离 lane 1 `45.9`、末根 `27.1`、最小半径 `10.3`（穿过圆心）；
  `2v2` … `8v8` 同样是 20 根、首尾贴对应线。
- `pnpm exec vitest run test/majview/geometry.test.ts test/majview/simai.parity.test.ts` 通过；
  编辑器里加载 `(120){4}1v1[4:1],` 能看到星星头 + 从判定线出去再回来的滑条。

## 注意

- 生成脚本仍然要读 MajdataPlay 的 prefab：本仓库同级目录（`../MajdataPlay/MajdataPlay/...`）
  或 `MAJDATAPLAY_SLIDES`，也可以直接把目录当参数传（本机是平铺的 `E:\MajdataPlay\Assets\...`）。
- 形状表是生成产物、已入库，网页播放器运行时不读 Unity 资源。
- 这次只补了 `1v1`：MajdataPlay 里同样没有 `Star_V_5`（`1v5` 之类的「直径 V」），
  上游同样不支持，解析时仍会丢掉那条滑条。
