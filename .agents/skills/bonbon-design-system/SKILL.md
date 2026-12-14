---
name: bonbon-design-system
description: Bonbon Admin 专属视觉配色与微交互规范：定义 SnowUI 12 级感知均匀中性色阶、90/8/2 配色克制法则、motion/react 物理反馈动效令牌与布局保留约束。新增或修改任何页面、弹窗、卡片、Tab 切换或深浅主题样式时触发。
---

# Bonbon Admin 视觉与交互设计规范

新增或修改本项目任何页面、弹窗、卡片、Tab 切换与主题样式时，必须严格遵守以下四条基线。

## 1. 感知均匀 12 级中性色阶（禁止手写零散 Hex）

所有明暗层级统一定义在 [src/styles/theme.css](file:///c:/Users/Administrator/Desktop/The-Am/src/styles/theme.css)（`main.tsx` 最后引入，深色选择器必须使用 `[data-theme='dark']`）：

- **浅色模式（Linear / Stripe Zinc Neutral + Stripe Indigo）**：
  - 画布与表面阶梯：`--neutral-1: #F4F4F5`（主画布）→ `--neutral-2: #FFFFFF`（主卡片）→ `--sidebar-bg: #FAFAFA`（侧栏/轻表面）→ `--neutral-3: #EBECEF`（次级底/分段槽）→ `--neutral-4: #E4E4E7` → `--neutral-5: #D4D4D8`
  - 边框阶梯：`--neutral-6: rgba(24, 24, 27, 0.06)` / `--neutral-7: rgba(24, 24, 27, 0.10)` / `--neutral-8: rgba(24, 24, 27, 0.18)`
  - 强调与文字：`--neutral-9: #4F46E5` / `--neutral-10: #4338CA` / `--neutral-11: #71717A` / `--neutral-12: #18181B`
- **深色模式（OLED Obsidian Black，开启 `antialiased`）**：
  - 画布与表面阶梯：`--neutral-1: #010101`（OLED 纯黑画布）→ `--neutral-2: #121214`（顶栏/侧栏/主壳）→ `--neutral-3: #1A1A1D`（卡片）→ `--neutral-4: #242428`（Hover/高亮块）→ `--neutral-5: #2E2E33`
  - 边框阶梯：`--neutral-6: rgba(255, 255, 255, 0.06)` / `--neutral-7: rgba(255, 255, 255, 0.10)` / `--neutral-8: rgba(255, 255, 255, 0.18)`
  - 强调与文字：`--neutral-9: #7C93FF` / `--neutral-10: #9BB0FF` / `--neutral-11: rgba(255, 255, 255, 0.68)` / `--neutral-12: #FFFFFF`

## 2. 「90 / 8 / 2」有秩序的清透彩色法则

- **90% 中性阶梯**：画布、卡片底面、表格、正文全部落在 `--neutral-1..5` 与 `--ink / --ink-2 / --ink-3`。
- **8% 结构与语义微彩**：使用 1px 极细 `--line` / `--line-soft` 分隔，并通过 5 个互不撞色的清透语义色做有秩序的视觉引导（天蓝 `--min-blue`、紫罗兰 `--min-lavender`、翠绿 `--min-mint`、琥珀 `--min-amber`、珊瑚 `--min-coral`）——仅用于节点徽章、KPI 图标与柔和顶染底色，不铺满高饱和卡片底色；常规侧栏导航图标保持中性单色（默认 `--sidebar-muted` → 悬停 `--sidebar-ink-strong` → 仅当前选中项使用品牌钴蓝点亮）。
- **2% 品牌激活强调**：主按钮、阶段选中胶囊、日历切换激活块统一使用 Stripe Indigo 品牌色 `--primary`（浅色 `#4F46E5` / 深色 `#637BFF`）配 `#FFFFFF` 文字，取代纯黑白选中块。
- **「专项应用」分主题反差卡片（`.side-group--apps`）**：为让侧栏底部独立业务模块一眼区别于常规部门导航且避免纯黑白或分色图标，其图标保持与正文协调的单色系，卡片无边框并采用浅/深双色系区分（浅色主题：丝绒皇家紫渐变 `#7E22CE → #581C87 → #3B0764` 配纯白激活胶囊；深色主题：暗夜玫瑰酒红 `#4A1228 → #290A17` 配 `#F43F5E` 玫瑰红激活胶囊）。
- **明确禁令**：
  - **卡片一律无边框（Borderless Cards）**：所有卡片容器禁止加 `border` 以及用 `box-shadow: 0 0 0 Xpx` 模拟的描边环，必须仅通过「画布与卡片的明暗底色差 + 柔和弥散环境阴影」来展现立体视觉层级（仅输入框、按钮、表格/甘特图内部网格线保留细线）。
  - 禁止给侧栏一列常规导航图标按顺序轮播彩虹多色（红橙黄绿蓝紫），常规导航仅在选中态用单一主品牌色点亮。
  - 禁止在任何圆角卡片、按钮或选中胶囊上添加单边彩色装饰线/竖条（如 `border-top` / `border-left` / `inset 3px 0 0` 等），避免破坏圆角轮廓；色相区分仅通过柔和底色、图标与数值色彩实现。
  - 禁止高饱和多段渐变主按钮（如旧紫蓝渐变 CTA）。
  - 禁止大面积强光晕、侧栏聚光雾、日历斜纹噪点或重度玻璃拟态高光反光层。
  - 深色选中卡片使用渐变/提亮底色时，必须设 `border-color: transparent; background-origin: border-box; background-clip: border-box;`，防止底部出现 1px 杂色边线。

## 3. 克制物理反馈微交互（`src/lib/motion.ts`）

所有 `motion/react` 动效参数统一引用 [src/lib/motion.ts](file:///c:/Users/Administrator/Desktop/The-Am/src/lib/motion.ts)，并在 [src/main.tsx](file:///c:/Users/Administrator/Desktop/The-Am/src/main.tsx) 根节点包裹 `<MotionConfig reducedMotion="user">`：

- **分段 Tab / 阶段切换滑动指示器**：使用 `layoutId` + `SPRING_PILL`（`stiffness: 520, damping: 38, mass: 0.7`，约 180ms 利落收束、无橡皮回弹），确保同一视图中 `layoutId` 命名唯一。
- **弹窗 / 浮层显隐**：统一使用 `<AnimatePresence>` + `BACKDROP_VARIANTS`（`BACKDROP_TRANSITION` `160ms`）+ `MODAL_VARIANTS`（`SPRING_PANEL` `200ms`，`MOTION_EASE = [0.2, 0.8, 0.2, 1]`）。
- **统一三态交互**：可点击按钮/分段选项明确区分 `hover`（表面/文字微提亮）→ `active`（`scale(0.985)` 按压反馈）→ `selected`（清晰层级对比），并在 `prefers-reduced-motion: reduce` 下关闭位移与缩放。

## 4. 严格保留现有布局与信息架构

- 任何视觉与交互升级必须严格遵守 [.agents/rules/preserve-layout.md](file:///c:/Users/Administrator/Desktop/The-Am/.agents/rules/preserve-layout.md)，不得擅自重构侧栏分组、顶栏、阶段轴与三栏工作台布局。
