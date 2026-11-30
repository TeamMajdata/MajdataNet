# 只读编辑器也能开设置；手机端不再自动把焦点给文本编辑器

日期：2026-11-30
分支：`main`

## 背景

1. 只读（在线谱面 `?id=` 预览）的工具栏只留了「返回谱面页 / BPM Tap / 快捷键」，
   **设置**被一起藏掉了；但判定区、隐藏 note、时间轴缩放这些设置对只读预览同样有用。
2. 手机端拖一下时间轴、关掉右键菜单或执行一次镜像变换，代码里的 `editor.focus()` 会把焦点塞回
   Monaco，软键盘立刻弹出来盖住画面——这些都不是用户想打字的时候。

## 前端改动

| 位置 | 改动 |
| --- | --- |
| `src/pages/EditorPage.tsx` | 只读工具栏加回「设置」按钮（`disabled={!folder}`，只读下只是不能保存，面板本身照常可用）；新增 `isMobile = useMediaQuery('(max-width: 820px)')`，与编辑器窄屏布局同一个断点 |
| `src/pages/EditorPage.tsx` | 手机端跳过所有程序化 `focus()`：`focusEditor`（拖动时间轴结束）、`closeTextMenu`（收起右键菜单）、`applyTransform`（镜像变换后）。桌面端行为不变 |
| `docs/design/edit.md` | 只读菜单说明补上「设置」；新增「手机端不抢焦点」小节 |

## 验证

浏览器（`?debug=1`）：

- 只读：`/editor?id=TEST&level=4`（stub 掉谱面接口）工具栏为 `← 返回谱面页 / 设置 / BPM Tap / 快捷键`，
  右上角「在线谱面 · 只读」徽标仍在；点「设置」弹出设置窗，里面有滑杆/输入框等真实控件。
- 手机（390×844，touch）：拖时间轴后 `document.activeElement` 仍是 `BODY`，时钟正常变化（`0:01`）；
  桌面（1280）：同样的拖动结束后 `document.activeElement` 是 `DIV.native-edit-context`（回焦照旧）。
- `pnpm lint`、`tsc -b` 通过。

## 注意

- 断点是 `max-width: 820px`（和 CSS 里的手机布局一致），不是 `pointer: coarse`：
  带触摸的宽屏笔电仍按桌面处理。
- 用户直接点编辑区时仍由浏览器聚焦，这里只拦程序化 `focus()`。
