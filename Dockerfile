# syntax=docker/dockerfile:1.7

# ---------------------------------------------------------------------------
# India Macro Terminal — production image.
#
# Multi-stage: dependencies are installed once, the Next.js standalone bundle is
# built, and the runtime layer carries only what is needed to serve. Python is
# included because the ETL worker shells out to the collectors in `python/`.
# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --ignore-scripts && npx prisma generate

FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN mkdir -p public
ENV NEXT_TELEMETRY_DISABLED=1
# `public/` is committed, but guarantee it exists: a missing COPY source is a
# hard build failure, and this is exactly the kind of path that goes missing
# when someone prunes an "empty" directory.
RUN mkdir -p /app/public
# The build only needs the schema to generate the client; no database is touched.
RUN npx prisma generate && npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
      openssl ca-certificates python3 python3-pip tini \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    PYTHON_BIN=python3

COPY python/requirements.txt /app/python/requirements.txt
RUN pip3 install --no-cache-dir --break-system-packages -r /app/python/requirements.txt

# Non-root: the container never needs to write outside /tmp.
RUN groupadd --system --gid 1001 terminal \
    && useradd --system --uid 1001 --gid terminal terminal

COPY --from=builder --chown=terminal:terminal /app/public ./public
COPY --from=builder --chown=terminal:terminal /app/.next/standalone ./
COPY --from=builder --chown=terminal:terminal /app/.next/static ./.next/static
COPY --from=builder --chown=terminal:terminal /app/prisma ./prisma
COPY --from=builder --chown=terminal:terminal /app/python ./python
COPY --from=builder --chown=terminal:terminal /app/scripts ./scripts
COPY --from=builder --chown=terminal:terminal /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=terminal:terminal /app/node_modules/@prisma ./node_modules/@prisma
# tsx powers the ETL worker entrypoint (`node --import tsx scripts/scheduler.ts`).
COPY --from=builder --chown=terminal:terminal /app/node_modules/tsx ./node_modules/tsx
COPY --from=builder --chown=terminal:terminal /app/node_modules/esbuild ./node_modules/esbuild

USER terminal
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# tini reaps the Python child processes the ETL bridge spawns.
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.js"]
