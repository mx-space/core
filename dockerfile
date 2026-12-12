FROM node:26-alpine AS builder
ENV MONGOMS_DISABLE_POSTINSTALL=1
ENV REDISMS_DISABLE_POSTINSTALL=1
WORKDIR /app
COPY . .
RUN apk add git make g++ alpine-sdk python3 py3-pip unzip
# Node.js 26 no longer ships corepack in the image; install it from npm and let
# it resolve pnpm from the root package.json `packageManager` field.
RUN npm i -g corepack@0.36.0
RUN corepack enable
RUN corepack prepare --activate
RUN pnpm install
RUN pnpm bundle
RUN mv apps/core/out ./out
RUN cp -R apps/core/src/database/migrations ./out/migrations
# Build the admin dashboard from this workspace instead of downloading a
# prebuilt release. Vite emits apps/admin/dist/{index.html,assets,js}; the
# server expects index.html at the asset root, so copy dist/* into out/admin
# (flattening the dist/ wrapper, matching the old download layout exactly).
RUN pnpm --filter @mx-admin/admin run build
RUN mkdir -p ./out/admin && cp -R apps/admin/dist/. ./out/admin/
# Stamp the built-in admin version (mirrors the runtime updater's `version` file).
RUN node -p "require('./apps/admin/package.json').version" > ./out/admin/version

FROM node:26-alpine AS runner

RUN apk add zip unzip postgresql-client bash fish rsync jq curl openrc tini ffmpeg --no-cache

WORKDIR /app
COPY --from=builder /app/out .

RUN npm i sharp -g
RUN npm i sharp
# WsAdapter, sandbox workers and loro-crdt (reads its wasm next to itself) load outside the Vite bundle.
# The production image only copies the Vite bundle, so install it next to sharp.
RUN npm i ws@8.23.1 undici@8.14.0 loro-crdt@1.19.1

COPY --chmod=755 docker-entrypoint.sh .

# V8 code cache for the bundle. Warmed at build time so the cache ships inside
# the image — a fresh container (rolling deploy) hits it on first boot instead
# of re-parsing the ~6MB bootstrap chunk. The dummy env vars only satisfy
# app.config's eager validation during warmup; they are not baked into ENV.
ENV NODE_COMPILE_CACHE=/app/.compile-cache
RUN SNOWFLAKE_WORKER_ID=0 \
    ENCRYPT_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
    node -e "const fs=require('fs');Object.assign(globalThis,{isDev:false,cwd:process.cwd(),consola:console});const c=fs.readdirSync('./chunks').find(n=>n.startsWith('bootstrap-'));import('./chunks/'+c).then(()=>process.exit(0),e=>{console.warn('[warmup] skipped:',e.message);process.exit(0)})" \
    && du -sh /app/.compile-cache

ENV NODE_ENV=production
ENV TZ=Asia/Shanghai
ENV MIGRATIONS_DIR=/app/migrations

EXPOSE 2333

ENTRYPOINT [ "/sbin/tini", "--", "./docker-entrypoint.sh" ]
