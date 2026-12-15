# Bonbon Admin 上云部署指南（Vercel + Neon Postgres + Vercel Blob）

本项目已内置完整的 **云端统一接口层（`src/api/`）** 与 **Vercel Serverless API（`api/`）**。不配环境变量时继续跑浏览器本地存储；配置好 Neon Postgres 与 Vercel Blob 后，即自动切换为**云端多端实时同步（支持图纸、PDF 与大体积 MP4 视频直传播放）**。

---

## 第一步：把代码推送到 GitHub

1. 在 GitHub 创建一个私有仓库（如 `bonbon-admin`）。
2. 在项目根目录执行：
   ```bash
   git add .
   git commit -m "feat: add cloud sync and vercel blob upload"
   git remote add origin https://github.com/你的用户名/bonbon-admin.git
   git push -u origin main
   ```

---

## 第二步：导入到 Vercel 并开通云数据库 & 云存储（均免费）

1. 登录 [Vercel](https://vercel.com) → **Add New Project** → 选择刚推送的 GitHub 仓库，Framework 选择 **Vite**，直接点击 **Deploy** 完成首次上线。
2. 进入项目顶部的 **Storage** 标签页：
   - **添加云数据库（存门店、排期、账号、任务数据）**：点击 **Browse Marketplace / Connect Store** → 搜索选择 **Neon**（Serverless Postgres，免费 0.5 GB）→ 按提示创建后连接到当前项目（会自动注入 `DATABASE_URL`）。
   - **添加图纸与小文件存储（非培训模块）**：同样在 **Storage** 中创建 **Blob** 存储并连接到当前项目（会自动注入 `BLOB_READ_WRITE_TOKEN`）。
3. **配置腾讯云 COS（专用于培训管理板块的视频、课件文档、主题海报）**：
   - 在腾讯云 **对象存储 COS** 创建存储桶，访问权限选择 **公有读私有写**。
   - 在存储桶 **安全管理 → 跨域访问 CORS 设置** 添加规则：来源 Origin 填 `*`（或你的 Vercel 域名），允许方法勾选 `GET`、`PUT`、`POST`、`HEAD`，Allow-Headers 填 `*`，Expose-Headers 填 `ETag`。
   - 在 Vercel 项目 **Settings → Environment Variables** 中添加：
     - `COS_SECRET_ID`
     - `COS_SECRET_KEY`
     - `COS_BUCKET`（例如 `bonbon-videos-125xxxxxx`）
     - `COS_REGION`（例如 `ap-shanghai`）
     - `COS_PUBLIC_BASE_URL`（可选，绑定自定义 CDN 域名时填写）
4. 回到 **Deployments**，点击最近一次部署右侧的 **`...` → Redeploy**（重新部署使新环境变量生效）。

部署完成后打开 `https://你的域名/api/health`，若返回 `postgres: true, blob: true, cos: true`，说明全部云端持久化与双云分流已就绪。

---

## 第三步：后续前后端分离如何迁移

- 前端所有云端请求统一通过 `src/api/client.ts` 的 `VITE_API_BASE_URL` 发起：
  - 将 [server/](../server/index.ts) 部署到自己的云服务器（阿里云 / 腾讯云）后，实现相同的 `/api/health`、`/api/state`、`/api/upload` 接口或替换为完整业务 REST 接口；
  - 打包前端时设置环境变量 `VITE_API_BASE_URL=https://api.你的域名.com`，页面组件代码无需任何改动即可完成前后端分离。
