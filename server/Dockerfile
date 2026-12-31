FROM node:20-slim

ARG NPM_REGISTRY=https://registry.npmmirror.com

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm config set registry "${NPM_REGISTRY}"

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src

RUN npx prisma generate && npm run build \
  && mkdir -p /app/uploads/patrol /app/uploads/videos /app/uploads/courses /app/uploads/drawings

EXPOSE 3001

CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/index.js"]
