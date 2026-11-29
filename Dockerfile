# ── Stage 1: build the API (TypeScript → dist) ───────────────────────────
FROM node:22-alpine AS api-build
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
COPY apps/api/ apps/api/
COPY packages/shared/ packages/shared/
RUN npm run build -w apps/api

# ── Stage 2: build the web app (Vite → dist) ─────────────────────────────
FROM node:22-alpine AS web-build
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
COPY apps/web/ apps/web/
RUN npm run build -w apps/web

# ── Stage 3: slim runtime — API serves the built web app ────────────────
FROM node:22-alpine
WORKDIR /repo
ENV NODE_ENV=production
RUN apk add --no-cache curl
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev --no-audit --no-fund 2>/dev/null || npm install --omit=dev --no-audit --no-fund
COPY --from=api-build /repo/apps/api/dist apps/api/dist
COPY --from=web-build /repo/apps/web/dist apps/web/dist
ENV WEB_DIST_DIR=/repo/apps/web/dist
ENV UPLOAD_DIR=/repo/data/uploads
VOLUME ["/repo/data/uploads"]
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD curl -sf http://localhost:4000/api/health || exit 1
CMD ["node", "apps/api/dist/index.js"]
