# Dockflow app image (PLAN row 44): the same tree CI smoke-tests on
# the runner, packaged so the smoke suite runs inside the app
# container instead. Bun version matches CI BUN_VERSION /
# package.json packageManager; keep the three in sync.
FROM oven/bun:1.4.4

WORKDIR /app

# Workspace manifests first so dependency install caches across
# source-only changes.
COPY package.json bun.lock bunfig.toml ./
COPY packages/client/package.json packages/client/package.json
COPY packages/server/package.json packages/server/package.json
COPY packages/lib/package.json packages/lib/package.json
RUN bun install --frozen-lockfile

COPY . .

# The server serves the built web client; smokes import server and
# client modules from source, so the image carries both.
RUN bun run build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["bun", "run", "packages/server/src/index.ts"]
