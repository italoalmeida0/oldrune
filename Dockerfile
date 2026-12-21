# =============================================================================
# Open OldRune — Multi-Stage Production Dockerfile (Coolify & Docker Ready)
# Runtime: oven/bun:1 | Zero External Server Dependencies | Persistent SQLite
# =============================================================================

# --- Stage 1: Build static wiki index & multi-page client bundles ---
FROM oven/bun:1 AS builder

WORKDIR /app

# Install dependencies first for optimal Docker layer caching
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile || bun install

# Copy application source and public 3D/audio/media assets (never local DBs!)
COPY tsconfig.json tsconfig.server.json vite.config.ts ./
COPY index.html play.html wiki.html ./
COPY shared ./shared
COPY server ./server
COPY client ./client
COPY scripts ./scripts
COPY public ./public

# 1. Generate public/wiki-data.json from authoritative shared/ game tables
# 2. Bundle multi-page Vite app (/, /play, /wiki) into dist/client/ & typecheck server
RUN bun run build:wiki && bun run build

# --- Stage 2: Lean production runtime ---
FROM oven/bun:1 AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    PORT=43594 \
    HOST=0.0.0.0 \
    DB_PATH=/app/data/open-oldrune.sqlite \
    PUBLIC_URL=https://oldrune.cc

# Copy runtime server, shared engine tables, and built multi-page client assets
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/server ./server
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/dist/client ./dist/client

# Persistent SQLite database directory (mount a Coolify/Docker volume at /app/data)
RUN mkdir -p /app/data
VOLUME ["/app/data"]

EXPOSE 43594

# Native Bun healthcheck (zero curl/wget dependency)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD bun -e "const p = process.env.PORT || 43594; const r = await fetch('http://127.0.0.1:' + p + '/api/health'); if (!r.ok) process.exit(1);"

CMD ["bun", "run", "server/index.ts"]
