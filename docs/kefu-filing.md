# 客服部筹建流程 · 技术文档

> 适用项目：云阿蛮 / Bonbon Admin（React 19 + TypeScript 6 + Vite 6 + Tailwind v4）
> 范围：2026-12-09 迭代内容（客服部任务管理、建档资料填报、计划开业日历、全门店管理联动、通用确认弹窗、主题调整）

> [!NOTE]
> 本项目为纯前端演示，所有数据都存在 `localStorage`。接入真实后端时，只需替换各数据模块的读写实现，组件层无需改动。

---

## 1. 总体流程

```mermaid
flowchart LR
  A["全门店管理<br/>状态 = 筹备中"] --> B["客服部 · 任务管理<br/>自动进入 设计阶段"]
  B --> C["按里程碑流转<br/>首批 → 建档 → 到货 → 发货 → 广告 → 开业准备"]
  C -->|建档资料 · 完成| D["建档资料弹窗<br/>暂存 / 提交"]
  D -->|提交| E["云南线上运营部<br/>建档资料面板"]
  C -->|是否开业 · 确认开业| F["全门店管理<br/>状态 = 营业中"]
```

---

## 2. 文件清单

| 文件 | 类型 | 职责 |
| --- | --- | --- |
| [KefuStoreTaskBoard.tsx](../src/components/KefuStoreTaskBoard.tsx) | 组件 | 客服部筹建门店任务看板（里程碑、逾期规则、完成动画、已完成折叠） |
| [StoreFilingModal.tsx](../src/components/StoreFilingModal.tsx) | 组件（新） | 建档资料填报弹窗（三大类字段、文件上传、暂存、提交） |
| [YunnanOnlineFilingPanel.tsx](../src/components/YunnanOnlineFilingPanel.tsx) | 组件（新） | 云南线上运营部接收已提交的建档资料 |
| [kefu-filing.ts](../src/data/kefu-filing.ts) | 数据（新） | 建档资料存储（草稿 / 已提交） |
| [DeptCustomerCalendar.tsx](../src/components/DeptCustomerCalendar.tsx) | 组件 | 右侧日历：客服部改为「每日计划开业看板」 |
| [ConfirmDialog.tsx](../src/components/ConfirmDialog.tsx) | 组件（新） | 通用主题确认弹窗，替代 `window.confirm` |
| [StoresView.tsx](../src/views/StoresView.tsx) | 页面 | 全门店管理：字段重排、开业时间修复、改回筹备中重置任务 |
| [PermissionsView.tsx](../src/views/PermissionsView.tsx) | 页面 | 删除人员改用 `ConfirmDialog` |
| [DeptOverview.tsx](../src/views/DeptOverview.tsx) / [DeptOverview.css](../src/views/DeptOverview.css) | 页面 | 挂载看板与线上运营面板；左侧阶段卡去编号、收窄、居中 |
| [org.ts](../src/data/org.ts) / [tasks.ts](../src/data/tasks.ts) | 数据 | 删除客服部「运营管理诊断」(s8) 阶段及其任务 |
| [theme.css](../src/styles/theme.css) | 样式 | 深色主题去紫改中性炭黑；侧栏选中态改为普通底块 |

---

## 3. 客服部任务管理（KefuStoreTaskBoard）

### 3.1 门店来源

- 读取 `useStoresStore()`，筛选 `status === '筹备中'` 的门店。
- 每家门店按里程碑规则生成 7 项任务，截止日 = 开业时间 − 「开业前 N 天」。
- 门店无合法开业时间时，默认取「今天 + 18 天」。

### 3.2 默认里程碑

| key | 任务名称 | 所属阶段 | 完成后进到 | 开业前(天) |
| --- | --- | --- | --- | --- |
| `design` | 图纸已出 | 设计阶段 | 首批阶段 | 30 |
| `first-batch` | 首批已做 | 首批阶段 | 建档资料 | 20 |
| `profile` | 建档资料 | 建档资料 | 到货时间 | 25 |
| `arrival` | 到货时间给到 | 到货时间 | 发货阶段 | 20 |
| `shipping` | 物料均已发出 | 发货阶段 | 广告物料 | 10 |
| `ads` | 广告物料已发 | 广告物料 | 开业准备 | 7 |
| `opening` | 是否开业？ | 开业准备 | 已开业 | 1 |

### 3.3 当前阶段推导（核心规则）

```ts
const getStoreCurrentStage = (tasks) =>
  tasks.find((t) => !t.done)?.stageName ?? '已开业'
```

- 不单独存「当前阶段」字段，而是取**第一个未完成任务**所在阶段。
- 允许提前完成后续任务：先记录，不跳过前置卡点；前置补完后自动跳过已完成的后续节点。
- 左侧时间线点击某阶段 → 中间只显示当前停在该阶段的门店。

### 3.4 完成动作

| 场景 | 行为 |
| --- | --- |
| 普通任务 | 520ms 完成动画（绿色进度扫过 + 卡片左滑），之后写入 `done: true` |
| 推动门店换阶段 | 门店卡右上角弹出「✓ 进入 XX →」 |
| `建档资料` | 不直接完成，先打开 `StoreFilingModal`，提交成功后才执行完成 |
| `是否开业？` | 调 `updateStoreRecord` 把门店改为「营业中」，从看板移出 |

其它操作：`+3天`（截止日顺延）、编辑（标题 + 日期，用 `HandoverDatePicker`）、删除、已完成项「撤销完成」。

### 3.5 逾期规则配置

- 入口：看板标题旁「逾期规则」按钮。
- 可改：任务名称、完成后进到（自定义下拉 `RuleStageSelect`）、开业前天数（0–365）。
- 保存后：写入 `bonbon:kefu-milestone-rules:v1`，并**重算所有筹备中门店未完成任务**的截止日。
- 「恢复默认」回到 3.2 的默认值。

### 3.6 交互与视觉约定

- 展开门店：整卡抬升（`z-10` + 多层投影），不使用彩色描边。
- 已完成任务默认折叠在底部「已完成 N 项」，可展开查看。
- 任务卡左侧竖线 3px、50% 透明度，颜色跟随「完成后进到」阶段。
- 展开/收起同步折叠，无空白停顿；不使用 hover 位移，避免点击抖动。

### 3.7 改回筹备中重置

`StoresView` 保存时，若门店从其它状态改为「筹备中」，调用 `resetKefuStoreTasks(storeId)` 清空旧进度；看板侧也兜底：已保存记录全部完成时重新生成默认任务。

---

## 4. 建档资料填报（StoreFilingModal）

### 4.1 字段

| 分组 | 字段 | 类型 | 默认带入 |
| --- | --- | --- | --- |
| 基础信息 | 门店名称 | 文本 | `store.name` |
| | 门店详细地址 | 文本 | 省 + 市 + `store.address` |
| | 营业电话 | 电话 | `store.phone` |
| | 营业时间 | 文本 | `10:00 - 22:00` |
| | 开业时间 | 日期 | `store.openedAt` |
| 结算信息 | 营业执照 | 文件 | — |
| | 法人银行卡账户 | 文件 | — |
| | 法人身份证（正面 / 反面） | 文件 ×2 | — |
| | 开户行 | 文本 | — |
| | 银行预留电话 | 电话 | — |
| 授权信息 | 门店授权登录手机号 | 电话 | `store.phone` |

所有字段提交时必填；`-` 等占位值会被清洗为空。

### 4.2 文件上传

- 接受 `image/*` 与 `.pdf`。
- 图片自动压缩：最长边 1280px、JPEG 质量 0.8，转为 Data URL 存储。
- 非图片文件限制 2MB。
- 支持预览（图片 / PDF iframe）、更换、移除。

### 4.3 暂存（防丢失）

以下任一操作都会自动保存草稿：「暂存」按钮、「关闭 ×」、点击遮罩、`Esc`。

- 草稿状态在任务卡上显示「已暂存」标签。
- 再次打开优先读取已有记录，文字与附件全部保留。
- 「取消」按钮不保存本次修改。
- 写入失败（超出 `localStorage` 容量）时提示压缩附件。

### 4.4 提交

`submitStoreFilingToOnline(record, submittedBy)` → `status = 'submitted'`，记录提交时间与提交人 → 触发客服任务完成并推进阶段。

---

## 5. 数据层（kefu-filing.ts）

```ts
interface StoreFilingRecord {
  storeId: string
  status: 'draft' | 'submitted'
  updatedAt: string
  submittedAt?: string
  submittedBy?: string
  storeName: string; address: string; businessPhone: string
  businessHours: string; openedAt: string
  businessLicenseFile: FilingFileItem | null
  legalBankAccountFile: FilingFileItem | null
  legalIdFrontFile: FilingFileItem | null
  legalIdBackFile: FilingFileItem | null
  bankName: string; bankReservedPhone: string
  authLoginPhone: string
}

interface FilingFileItem { name: string; size: number; type: string; dataUrl: string }
```

| 导出 | 说明 |
| --- | --- |
| `useStoreFilings()` | `useSyncExternalStore` 订阅全部记录 |
| `getStoreFiling(storeId)` | 读取单店记录 |
| `saveStoreFilingDraft(record)` | 保存草稿，返回是否成功 |
| `submitStoreFilingToOnline(record, by?)` | 提交至线上运营部，返回是否成功 |

---

## 6. 云南线上运营部面板（YunnanOnlineFilingPanel）

- 仅在 `/dept/yunnan-online` 显示，且有已提交记录时才出现。
- 按提交时间倒序列出门店，展开可看全部字段，点击附件按钮预览 4 份证件。

---

## 7. 每日计划开业看板（DeptCustomerCalendar · 客服部）

| 指标 | 口径 |
| --- | --- |
| 全部客户 | 当前年份内「筹备中 + 营业中」且有开业时间的门店数 |
| 当月计划 | 当月开业时间、状态为「筹备中」的门店数（已开业不计） |
| 上月开业 | 上月开业时间、状态为「营业中」的门店数 |

- 日历格内按计划开业门店数显示彩色圆点（超过 5 家显示 `+N`）。
- 点击有圆点的日期 → 居中弹窗列出当日门店（名称、省市、筹备中）。
- 其它部门日历逻辑保持不变。

---

## 8. 全门店管理调整（StoresView）

- 修复「开业时间」日历被折叠分区 `overflow-hidden` 裁切、无法编辑的问题。
- 「一般信息」字段顺序：门店名称 → 开业时间 → 菜单定价 → 门店状态 → 省份 → 城市 → 详细地址 → 其余。
- 删除门店改用 `ConfirmDialog`。

---

## 9. 通用组件 ConfirmDialog

```tsx
<ConfirmDialog
  open={Boolean(target)}
  title="确认移除门店"
  description={...}
  confirmText="确认移除"
  tone="danger"            // 'danger' | 'primary'
  onConfirm={...}
  onCancel={...}
/>
```

- 通过 `createPortal` 挂到 `document.body`，因此**只使用全局 `:root` 变量**（`--surface`、`--line`、`--ink`、`--paper-2`），不依赖 `.shell.is-minimal` 下的 `--min-*` 变量。
- 支持 `Esc` 与点击遮罩关闭。

> [!IMPORTANT]
> 凡是 Portal 到 `body` 的弹窗 / 下拉，都不能使用 `--min-*` 或 `.min-frosted-card`，否则会变成透明。

---

## 10. 主题调整

- **深色主题**：工作区令牌由紫调改为中性炭黑（画布 `#0B0C0F`、卡片 `#14171E`、细边 `rgba(255,255,255,0.09)`），主色改为蓝 `#3B82F6`；专项应用卡片深色下改为炭灰渐变。
- **侧栏选中态**：恢复普通圆角底块（浅色 `#EEF2F8` / 深色 `#1F242F`），移除玻璃折射滤镜。

---

## 11. localStorage 键

| 键 | 内容 |
| --- | --- |
| `bonbon:kefu-store-tasks:v2` | 各门店里程碑任务进度 |
| `bonbon:kefu-milestone-rules:v1` | 逾期规则配置 |
| `bonbon:kefu-store-filing:v1` | 建档资料（草稿 / 已提交，含附件 Data URL） |

> [!WARNING]
> 附件以 Data URL 存在 `localStorage`，浏览器通常限制约 5MB。门店较多时容易超限，接入后端时应改为上传到对象存储，仅保存文件 URL。

---

## 12. 开发约定（本次沉淀）

1. 弹窗、下拉、日期选择器统一使用项目风格组件，**禁止原生 `<select>`、`<input type="date">`、`window.confirm`**。
2. 页面不写多余的说明/介绍文案。
3. 颜色走 CSS 变量，深浅两套主题同步补齐。
4. 提交前执行 `npm.cmd run type-check`。

---

## 13. 后端对接建议

| 前端函数 | 建议接口 |
| --- | --- |
| `saveStoreFilingDraft` | `PUT /api/stores/:id/filing`（status=draft） |
| `submitStoreFilingToOnline` | `POST /api/stores/:id/filing/submit` |
| 文件上传 | `POST /api/upload` → 返回 URL，`FilingFileItem.dataUrl` 改存 URL |
| 逾期规则 | `GET/PUT /api/kefu/milestone-rules` |
| 任务进度 | `GET/PUT /api/stores/:id/milestones` |

