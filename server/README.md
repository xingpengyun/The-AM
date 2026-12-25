# Bonbon Admin 后端服务（Fastify + Prisma + PostgreSQL）

## 一键启动（Windows 推荐）

1. 先打开 **Docker Desktop**（等待左下角变为绿色 `Engine running`）。
2. 双击项目根目录的 **`start-all.bat`**，会自动完成：
   - 启动本地 PostgreSQL（5432）与 Redis（6379）容器
   - 自动同步数据库表结构并初始化 3 个测试账号与基础数据
   - 启动后端 API 服务（`http://127.0.0.1:3001`）
   - 启动可视化数据库后台 Prisma Studio（`http://localhost:5555`）
   - 启动前端管理后台（`http://localhost:5173`）

## 手动启动命令（备用）

```powershell
$env:PATH = "C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6;$env:PATH"
cd server
docker compose up -d --wait
npx.cmd prisma db push
npm.cmd run prisma:seed
npm.cmd run dev
```

可视化数据库后台：
```powershell
cd server
npm.cmd run prisma:studio
```

## 默认测试账号

| 角色 | 账号 | 密码 | 权限范围 |
| --- | --- | --- | --- |
| 超级管理员 | `admin` | `123` | 全部 9 大部门、人员权限、全部模块 |
| 招商部成员 | `zhaoshang01` | `123456` | 仅招商部数据与选址评审 |
| 客服部成员 | `kefu01` | `123456` | 仅客服部筹建/建档与加盟商管理 |

## 已落地 8 大业务模块

1. **账号与权限**：`/api/auth/login`、`/api/auth/register`、`/api/auth/me`、`/api/users/*`
2. **全门店主档与任务档案**：`/api/stores/*`、`/api/stores/:id/advance`、`/api/stores/:id/task-records/*`
3. **通用云端同步兜底**：`/api/state`（PostgreSQL `app_kv_states`）
4. **招商客户流转与领导审核**：`/api/pipeline/cases/*`
5. **客服部筹建任务与建档**：`/api/kefu/tasks/*`、`/api/kefu/rules`、`/api/kefu/filings/*`
6. **培训排期甘特图与巡检报告**：`/api/peixun/lanes`、`/api/peixun/schedules/*`、`/api/patrol/reports`
7. **加盟商员工账号与课件库**：`/api/training/staff-accounts/*`、`/api/training/assignments`、`/api/courses/layout`
8. **选址评审与站内通知**：`/api/location-reviews/*`、`/api/notifications/*`
