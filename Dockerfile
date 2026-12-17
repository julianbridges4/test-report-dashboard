# syntax=docker/dockerfile:1
# One Dockerfile, two images (see docker-compose.yml):
#   target "api": the Fastify server, which applies migrations and then starts
#   target "web": nginx serving the built React app and proxying /api to "api"

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- build: install everything, build all three workspaces ----------
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/prisma7.config.ts packages/server/
COPY packages/server/prisma packages/server/prisma
COPY packages/web/package.json packages/web/
# The server's postinstall generates the Prisma client from the schema copied above.
RUN npm ci
COPY tsconfig.base.json ./
COPY packages packages
RUN npm run build

# ---------- prod-deps: only what the server needs at runtime ----------
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/prisma7.config.ts packages/server/
COPY packages/server/prisma packages/server/prisma
COPY packages/web/package.json packages/web/
RUN npm ci --omit=dev --workspace @trd/server

# ---------- api ----------
FROM ${NODE_IMAGE} AS api
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_URL=file:/data/trd.db
WORKDIR /app
COPY --from=prod-deps /app/node_modules node_modules
COPY --from=prod-deps /app/package.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/server/package.json /app/packages/server/prisma7.config.ts packages/server/
COPY --from=build /app/packages/server/prisma packages/server/prisma
COPY --from=build /app/packages/server/dist packages/server/dist
# The SQLite database lives in /data (a named volume in docker-compose.yml).
RUN mkdir -p /data && chown node:node /data
USER node
WORKDIR /app/packages/server
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Apply pending migrations (never destructive: history is append-only), then serve.
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/index.js"]

# ---------- web ----------
FROM nginx:stable-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/web/dist /usr/share/nginx/html
EXPOSE 80
