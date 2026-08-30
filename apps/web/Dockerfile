# syntax=docker/dockerfile:1.7
FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
ENV CI=1
COPY apps/web/package.json apps/web/package-lock.json ./apps/web/
RUN npm ci --prefix apps/web

FROM dependencies AS builder
COPY contracts ./contracts
COPY packages ./packages
COPY apps/web ./apps/web
ARG NEXT_PUBLIC_API_BASE
ARG NEXT_PUBLIC_DEMO_SITE_URL
ARG NEXT_PUBLIC_CONTACT_URL
ENV NEXT_PUBLIC_API_BASE=$NEXT_PUBLIC_API_BASE
ENV NEXT_PUBLIC_DEMO_SITE_URL=$NEXT_PUBLIC_DEMO_SITE_URL
ENV NEXT_PUBLIC_CONTACT_URL=$NEXT_PUBLIC_CONTACT_URL
RUN npm --prefix apps/web run build

FROM node:22-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3200
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3200
HEALTHCHECK --interval=15s --timeout=4s --start-period=20s --retries=4 \
  CMD node -e "fetch('http://127.0.0.1:3200/login').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
