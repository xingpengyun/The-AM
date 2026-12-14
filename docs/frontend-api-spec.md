# Bonbon Admin 前端接口规范与数据契约文档

本文档汇总 **Bonbon Admin** 前端当前调用及预留的全部后端接口，用于**前后端 Git 仓库分离开发、云端过渡测试部署、以及后续独立后端（`server/`）完整对接**。

---

## 1. 全局约定与前后端分离配置

### 1.1 接口基地址（`VITE_API_BASE_URL`）
前端所有后端 HTTP 请求统一经由 [src/api/client.ts](../src/api/client.ts) 的 `apiUrl(path)`（或 [src/services/backendClient.ts](../src/services/backendClient.ts)、[src/services/taskRecordApi.ts](../src/services/taskRecordApi.ts)）拼装：
- **Vercel / 同域部署**：`VITE_API_BASE_URL` 留空，直接请求同域 `/api/*`。
- **前后端独立域名部署**：在前端打包环境变量中设置：
  ```env
  VITE_API_BASE_URL=https://api.your-domain.com
  ```
  后端需放开对应前端域名的 CORS（`Access-Control-Allow-Origin` / `Authorization` / `Content-Type`）。

### 1.2 认证头
需要登录态的业务接口在请求头携带 Bearer JWT：
```http
Authorization: Bearer <token>
```
本地存储键：`bonbon:backend-jwt`（登录失效返回 HTTP `401` 时前端自动清除 token 并重新鉴权）。

### 1.3 统一响应结构 `ApiResponse<T>`（[src/services/api.ts](../src/services/api.ts)）
```ts
// 成功
{
  ok: true,
  code: "OK",
  message: "操作成功",
  data: T,
  requestId: string,
  serverTime: string, // ISO 8601
  errors: []
}

// 失败
{
  ok: false,
  code: ApiErrorCode, // 见下表
  message: string,
  data: null,
  requestId: string,
  serverTime: string,
  errors: Array<{ field?: string; message: string; code?: ApiErrorCode }>
}
```

#### 标准错误码
| `code` | 含义 |
| --- | --- |
| `OK` | 请求成功 |
| `BAD_REQUEST` | 请求参数格式有误 |
| `VALIDATION_ERROR` | 字段校验未通过（表单可按 `errors[].field` 标红） |
| `NOT_FOUND` | 目标记录不存在 |
| `CONFLICT` | 版本或唯一键冲突 |
| `UNAUTHORIZED` | 未登录或 Token 失效（触发前端清 Token 重登） |
| `STORAGE_UNAVAILABLE` | 存储服务暂不可用 |
| `NETWORK_ERROR` | 网络异常 |
| `INTERNAL_ERROR` | 服务端内部异常 |

### 1.4 分页参数与返回结构 `PageResult<T>`
- 请求 Query：`?page=1&pageSize=20`（`DEFAULT_PAGE = 1`，`DEFAULT_PAGE_SIZE = 20`，`MAX_PAGE_SIZE = 200`）
- 响应 `data`：
  ```ts
  {
    items: T[],
    page: number,
    pageSize: number,
    total: number,
    totalPages: number,
    hasNext: boolean
  }
  ```

---

## 2. 云端测试过渡接口（当前根目录 `api/`，可无缝迁移至独立后端）

在独立后端全量业务接口尚未全部拆表上线前，前端通过以下 3 个接口即可实现**多设备数据同步 + 图纸/大视频直传持久化**。

### 2.1 健康与存储探测
- `GET /api/health`
- 响应 `200`：
  ```json
  {
    "ok": true,
    "configured": true,
    "storage": {
      "postgres": false,
      "blob": true,
      "stateBackend": "blob"
    }
  }
  ```
  - `stateBackend` 取值：`"neon"`（Neon Postgres 已连）| `"blob"`（Vercel Blob 兜底）| `"none"`（仅前端本地运行）。

### 2.2 全量业务状态拉取与增量同步
- `GET /api/state`
  - 功能：前端启动时（[src/main.tsx](../src/main.tsx)）在挂载页面前拉取全部云端业务数据。
  - 响应 `200`：`{ ok: true, configured: true, backend: "neon" | "blob", count: number, entries: Record<string, string> }`
  - 未配置云存储返回 `503`：`{ ok: false, configured: false, error: string }`（前端自动静默降级本地模式）。

- `PUT /api/state`
  - 功能：前端数据变更后 `500ms` 防抖批量回写云端（[src/api/cloud-sync.ts](../src/api/cloud-sync.ts)）。
  - 请求体：`{ entries: Record<string, string | null> }`（值为 `null` 表示删除该键）。
  - 键过滤规则：仅同步 `bonbon` 前缀业务键；以下**设备私有键**不入云：`bonbon-theme`、`bonbon:theme`、`bonbon:session`、`bonbon_session`、`bonbon-sidebar-collapsed`。
  - 响应 `200`：`{ ok: true, backend: "neon" | "blob", updated: number, removed: number }`

#### 当前同步的全部业务存储键映射表
| 存储键 | 对应前端文件 | 存储内容说明 |
| --- | --- | --- |
| `bonbon:stores-directory:v2` | `src/data/stores.ts` | 全门店档案（一般信息、图纸信息、培训归档、特殊信息、置顶状态） |
| `bonbon:kefu-store-tasks:v2` | `src/components/KefuStoreTaskBoard.tsx` | 客服部筹建门店里程碑节点与发货分支进度 |
| `bonbon:kefu-milestone-rules:v1` | `src/components/KefuStoreTaskBoard.tsx` | 逾期提醒天数规则配置 |
| `bonbon:kefu-store-notes:v1` | `src/components/KefuStoreTaskBoard.tsx` | 客服看板门店小备注 |
| `bonbon:kefu-store-filing:v1` | `src/data/kefu-filing.ts` | 建档资料审核状态与证照附件 |
| `bonbon:peixun-gantt:lanes:v1` / `:items:v1` | `src/data/peixun-gantt.ts` | 培训排期甘特图带训门店泳道、容量与排期条 |
| `bonbon.inspection-training.v1` | `src/data/inspection-training.ts` | 门店员工账号、SOP 授权、培训任务下发、督导巡店与整改单 |
| `bonbon.course-manage.v2` | `src/data/course-manage.ts` | 培训课程分类与课件列表 |
| `bonbon:media-cloud-urls:v1` | `src/data/course-manage.ts` | 课件视频 / PDF / 海报对应的云端永久 URL 映射 |
| `bonbon:drawing-cloud-urls:v1` | `src/data/drawing-files.ts` | 门店施工图 / 平面图 / 效果图云端永久 URL 映射 |
| `bonbon:learner-active-skin` | `src/data/course-skins.ts` | 学员端预览激活皮肤 |
| `bonbon.location-reviews.v1` | `src/data/location-reviews.ts` | 选址评审点位与督导留言 |
| `bonbon.notifications.v1` | `src/data/notifications.ts` | 线索分配、签约领导审核、客服移交、图纸抄送站内通知 |
| `bonbon:task-records` | `src/data/task-records.ts` | S1–S11 阶段任务档案执行记录 |
| `bonbon_users` | `src/utils/auth.ts` | 本地演示人员账号与部门/功能权限列表 |

### 2.3 图纸 / PDF / 大体积视频直传接口
- `POST /api/upload`
  - 协议：适配 `@vercel/blob/client` 的 `handleUpload` 客户端直传握手协议（超过 `4 MB` 自动分片 `multipart: true`，最大支持 `500 MB`）。
  - 用途：门店施工图 / 平面图 / 效果图（`drawings/*`）、培训课程视频（`videos/*`）、课件 PDF/海报（`courses/*`）。
  - 后续切自建 OSS/COS/S3：后端实现同一预签名直传地址返回 `{ url, pathname }` 即可，前端封装在 [src/api/cloud-upload.ts](../src/api/cloud-upload.ts) 中，业务页面零改动。

---

## 3. 已对接的独立后端 REST 接口（对应 `server/`）

前端 `stores.ts`、`auth.ts`、`backendClient.ts` 与 `taskRecordApi.ts` 已按标准 REST 契约预置如下调用，当独立后端服务启动并配置 `VITE_API_BASE_URL` 后可直接接管：

### 3.1 认证与人员权限（[src/services/backendClient.ts](../src/services/backendClient.ts)、[src/utils/auth.ts](../src/utils/auth.ts)）
| 方法与路径 | 说明 | 请求体 / 参数 | 返回 `data` |
| --- | --- | --- | --- |
| `POST /api/auth/login` | 账号登录换取 JWT | `{ username, password, remember }` | `{ token: string, user?: Session }` |
| `POST /api/auth/register` | 新员工自助注册（默认待审核） | `{ username, password, displayName, department }` | 用户信息 |
| `GET /api/auth/me` | 获取当前登录态（需 Auth） | — | 当前用户 Session |
| `POST /api/users` | 管理员新增人员（需 Auth） | 账号资料与权限字段 | 创建后的用户 |
| `PATCH /api/users/:username/status` | 启用/停用或更新部门与模块权限（需 Auth） | `{ status, permissions?, ... }` | 更新后的用户 |
| `DELETE /api/users/:username` | 删除账号（需 Auth） | — | `{ username }` |

### 3.2 全门店管理（[src/data/stores.ts](../src/data/stores.ts)）
| 方法与路径 | 说明 | 请求体 / 参数 | 返回 `data` |
| --- | --- | --- | --- |
| `GET /api/stores` | 分页拉取门店列表（需 Auth） | `?page=1&pageSize=200`（`taskRecordApi` 另支持 `dept`, `stage`, `keyword`） | `PageResult<StoreRecord>` |
| `GET /api/stores/:id` | 获取单个门店详情 | — | `StoreRecord` |
| `POST /api/stores` | 新增门店记录（需 Auth） | `Omit<StoreRecord, 'id'>`（可选 `id`） | `StoreRecord` |
| `PUT /api/stores/:id` | 更新门店全量信息（含一般信息、图纸信息、培训归档、特殊信息） | `Omit<StoreRecord, 'id'>` | `StoreRecord` |
| `PATCH /api/stores/:id/pin` | 切换门店置顶状态（需 Auth） | — | `StoreRecord` |
| `DELETE /api/stores/:id` | 删除单个门店（需 Auth） | — | `{ id }` |
| `DELETE /api/stores` | 清空全部门店（需 Auth） | — | `{ cleared: true }` |

### 3.3 阶段流转与任务档案（[src/services/taskRecordApi.ts](../src/services/taskRecordApi.ts)）
| 方法与路径 | 说明 | 请求体 / 参数 |
| --- | --- | --- |
| `POST /api/stores/:id/advance` | 推进门店当前所处阶段 | `{ toStage?: StageKey, note?: string }` |
| `GET /api/stores/:id/task-records` | 分页查询门店任务执行档案 | `?page=1&pageSize=20&taskId=&keyword=` |
| `PUT /api/stores/:id/task-records/:taskId` | 保存单条节点任务执行结果、附件、线索/选址/评估表单 | `{ record: TaskRecordDraft }` |
| `POST /api/stores/:id/task-records/:taskId/communications` | 追加沟通记录 | `{ channel: 'phone' \| 'wechat', summary: string, at?: string }` |

---

## 4. 后续后端拆表实现的业务模块接口建议

随着 `server/` 仓库进入正式数据库表设计，可将第 2 节中的过渡 KV 状态按以下模块逐步迁移为独立业务接口：

1. **客户流转与招商审核（`/api/pipeline/cases`）**
   - `GET /api/pipeline/cases?dept=&taskId=`：按部门与任务节点拉取客户流转列表（包含 `handoffStatus`: `draft | pending_leader_review | rejected | handed_over_kefu`）。
   - `POST /api/pipeline/cases` / `PUT /api/pipeline/cases/:id`：保存招商线索、签约交接表（`L9a`）并推进阶段。
   - `POST /api/pipeline/cases/:id/handoff`：招商领导审核通过并移交客服，或驳回退回修改。
2. **客服部筹建任务与建档（`/api/kefu/*`）**
   - `GET /api/kefu/tasks` & `PUT /api/kefu/tasks/:storeId`：按门店读写设计/首批/建档/到货/发货（含 `food`/`other` 分支子项到货日与发货勾选）/广告/开业进度。
   - `GET/PUT /api/kefu/rules`：逾期规则配置（`daysBeforeOpen`）。
   - `GET/PUT /api/kefu/filings/:storeId`：门店建档资料及证照附件审核。
3. **培训排期与结业考核（`/api/peixun/*`）**
   - `GET/PUT /api/peixun/lanes`：带训门店列表与每日带训容量上限。
   - `GET/POST/PUT/DELETE /api/peixun/schedules`：排期条管理（含 `trainingStoreId`、`startDate`、`endDate`、`tone`、`assignees`）。
   - `POST /api/peixun/schedules/:id/assessment`：提交培训考核结果与学员成绩，归档至 `StoreRecord.trainingRecords` 并移除排期。
4. **加盟商员工管理与督导巡店（`/api/training/*` & `/api/inspections/*`）**
   - `GET/POST/PATCH/DELETE /api/training/staff-accounts`：门店员工手机号账号、启停用、SOP 权限开关。
   - `GET/POST/PATCH /api/training/assignments`：下发培训任务、章节打卡、交卷计分。
   - `GET/POST /api/inspections`：督导巡店检查与整改工单下发。
5. **培训课件库（`/api/courses`）**
   - `GET/PUT /api/courses/layout`：课程分类与课件（关联云端 `mediaUrl` 视频/PDF/海报地址）。
6. **选址评审与站内通知（`/api/location-reviews` & `/api/notifications`）**
   - `GET/POST/DELETE /api/location-reviews`、`POST /api/location-reviews/:id/comments`
   - `GET /api/notifications`、`PATCH /api/notifications/:id/read`、`POST /api/notifications/read-all`

---

## 5. 前端接口文件索引与分离切换步骤

- **接口文件清单**：
  - [src/api/client.ts](../src/api/client.ts) — 云端健康探活、`/api/state` 读写与全局 `VITE_API_BASE_URL`
  - [src/api/cloud-sync.ts](../src/api/cloud-sync.ts) — 启动拉取、500ms 防抖批量回写与导入/导出 JSON 工具
  - [src/api/cloud-upload.ts](../src/api/cloud-upload.ts) — 图纸与视频客户端大文件直传封装
  - [src/services/api.ts](../src/services/api.ts) — 统一 `ApiResponse<T>` / `PageResult<T>` 契约定义
  - [src/services/backendClient.ts](../src/services/backendClient.ts) — JWT 鉴权与 REST 请求封装（已接入 `apiUrl`）
  - [src/services/taskRecordApi.ts](../src/services/taskRecordApi.ts) — 门店阶段流转与任务档案 HTTP 客户端

- **切换至独立后端步骤**：
  1. 在独立后端 Git 仓库（原 `server/`）部署服务至云服务器并绑定域名（如 `https://api.example.com`）。
  2. 先期只需在后端实现第 2 节的 3 个接口（`/api/health`、`/api/state`、`/api/upload`），全站即可立刻读写自有服务器。
  3. 后续按第 3–4 节逐步替换为独立数据库表接口，前端只需设置 `VITE_API_BASE_URL=https://api.example.com` 并重新打包，无需重构页面组件。
