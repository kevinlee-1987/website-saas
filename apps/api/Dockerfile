# syntax=docker/dockerfile:1.7
FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
ENV CI=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package-lock.json ./apps/api/
RUN npm ci && npm ci --prefix apps/api

FROM dependencies AS builder
COPY prisma ./prisma
# contracts 是前后端共享的单一事实来源;API 侧的类型与运行时值(BLOCK_REGISTRY、
# LEAD_STAGES、TENANT_PLANS 等)都从 contracts/dist 再导出,build:api 的 prebuild
# 会先编译它 —— 少 COPY 这一层,构建期就会失败。
COPY contracts ./contracts
COPY packages/seo ./packages/seo
COPY apps/api ./apps/api
RUN npx prisma generate && npm run build:api

FROM dependencies AS migration
ENV NODE_ENV=production
COPY prisma ./prisma
# seed.ts 直接 import '../contracts/plans' 的 **源码**(tsx 现编,见 seed.ts 顶部注释),
# 所以这一层必须带 contracts 源码。少了它 `prisma db seed` 会以
# `Cannot find module '../contracts/plans'` 失败 —— 而 runbook 把灌初始数据
# 写成生产必做步骤,等于那一步根本没有镜像能执行。2026-09-18 实机部署时踩到。
COPY contracts ./contracts
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:22-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package-lock.json ./apps/api/
RUN npm ci --omit=dev && npm ci --omit=dev --prefix apps/api && npm cache clean --force
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/packages/seo/dist ./packages/seo/dist
# 运行时真的会 require 它(契约里的运行时值),不是只在编译期用。
COPY --from=builder /app/contracts/dist ./contracts/dist
COPY prisma/schema.prisma ./prisma/schema.prisma
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=4s --start-period=20s --retries=4 \
  CMD node -e "fetch('http://127.0.0.1:3001/health/ready').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "apps/api/dist/main.js"]
