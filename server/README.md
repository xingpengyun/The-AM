# Bonbon Admin 后端服务（Node.js + Fastify + Prisma + PostgreSQL + Redis）

## 1. 一键启动数据库与缓存（PostgreSQL + pgvector + Redis）

```bash
cd server
docker compose up -d
```

## 2. 安装依赖并初始化数据库

```bash
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init
```

## 3. 打开可视化数据库后台（Prisma Studio）

```bash
npm run prisma:studio
```

## 4. 启动后端开发服务（默认 http://127.0.0.1:3001）

```bash
npm run dev
```

健康检查：`GET http://127.0.0.1:3001/api/health`
