# 阿里云 + 宝塔面板一键部署指南（前后端 + PostgreSQL 全包）

本方案使用 **宝塔面板（管理 Nginx、HTTPS 证书、监控、定时备份） + Docker Compose（一键运行后端、PostgreSQL、Redis）**，前端静态文件直接由宝塔 Nginx 托管，大陆访问秒开，且不会遇到 Node/数据库环境冲突。

---

## 一、宝塔面板准备（仅需一次）

1. 在宝塔 **「软件商店」** 安装：
   - **Nginx**（任意稳定版）
   - **Docker 管理器**（确保命令行可用 `docker` 和 `docker compose`）
2. 确认阿里云安全组放行 `80` 和 `443` 端口（**不要**对外放行 `5432`、`6379`、`3001`，本方案已自动绑定在 `127.0.0.1` 仅本机访问）。

---

## 二、拉取代码并一键初始化

SSH 登录阿里云（或使用宝塔自带终端），依次执行：

```bash
cd /www/wwwroot
git clone https://github.com/xingpengyun/The-AM.git bonbon-admin
cd bonbon-admin
bash deploy/baota-init.sh
```

脚本会自动完成：
1. 生成随机强密码并写入 `deploy/.env` 和 `server/.env`；
2. 构建前端静态产物 `dist/`（如本机无 Node 20+ 会自动用 Docker 构建）；
3. 启动 `bonbon-postgres`、`bonbon-redis`、`bonbon-backend` 三个容器并同步表结构；
4. 首次检测到空库时自动导入 `server/prisma/dev-snapshot.sql`；
5. 自动执行 `http://127.0.0.1:3001/api/health` 健康检查。

---

## 三、在宝塔面板添加网站 + 配置 HTTPS

1. 打开宝塔 **「网站」→「添加站点」**：
   - **域名**：填你已备案的阿里云域名（如 `admin.你的域名.com`）
   - **根目录**：设为 `/www/wwwroot/bonbon-admin/dist`
   - **PHP 版本**：选 **纯静态**
2. 点开刚建好的站点 **「设置」→「配置文件」**，参考 [`deploy/baota-nginx.conf`](../deploy/baota-nginx.conf) 将里面的规则粘贴到 `server { ... }` 块内（替换原来的 `location /`），保存。
3. 在站点 **「设置」→「SSL」→「Let's Encrypt」**，勾选域名一键申请免费 HTTPS 证书并开启 **强制 HTTPS**（手机端调用摄像头拍照和 GPS 定位必须开启 HTTPS）。

打开 `https://你的域名` 即可直接访问！

---

## 四、后续日常更新代码（一行命令）

以后本地改完代码推送 Git 后，在阿里云终端执行：

```bash
cd /www/wwwroot/bonbon-admin && bash deploy/baota-update.sh
```

会自动拉代码、重新打包前端 `dist/`、重建并重启后端容器，**不会清空数据库和已上传文件**。

---

## 五、宝塔定时自动备份数据库

在宝塔 **「计划任务」** 新增任务：
- **任务类型**：Shell 脚本
- **执行周期**：每天 03:30
- **脚本内容**：
  ```bash
  bash /www/wwwroot/bonbon-admin/deploy/baota-backup-db.sh
  ```

备份会存放在 `/www/backup/bonbon-db/` 并自动保留最近 14 天。

---

## 六、可选：切换阿里云 OSS / 腾讯云 COS 存照片与视频

默认不填任何密钥时，照片和视频会自动存在服务器本机 `/www/wwwroot/bonbon-admin/server/uploads/`，立即可用。

正式给大量门店使用时，推荐打开 `server/.env` 填入 **阿里云 OSS** 参数（或继续用已有 **腾讯云 COS**）：

```env
OSS_ACCESS_KEY_ID="你的 AccessKeyId"
OSS_ACCESS_KEY_SECRET="你的 AccessKeySecret"
OSS_BUCKET="你的 Bucket 名"
OSS_REGION="oss-cn-hangzhou"
```

保存后执行一次重启即可无缝切换：

```bash
cd /www/wwwroot/bonbon-admin && docker compose --env-file deploy/.env -f deploy/docker-compose.baota.yml restart backend
```

> 建议在 OSS/COS 控制台给 `patrol/` 前缀设置 **180 天生命周期规则（转低频或自动删除）**，培训视频和巡检照片不再占用服务器公网带宽。
