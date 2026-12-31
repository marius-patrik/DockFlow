# Dockflow app image (PLAN row 44): the same tree CI smoke-tests on
# the runner, packaged so the smoke suite runs inside the app
# container instead. Bun version matches CI BUN_VERSION /
# package.json packageManager; keep the three in sync.
FROM oven/bun:1.4.4

# System tools the server shells out to, installed before the source
# copy so this layer caches across source-only changes:
#   git + openssh-client + ca-certificates  source control, ssh/https remotes
#   ripgrep, unzip                          workspace search, archive handling
#   ffmpeg (incl. ffprobe)                  video/music/image pipelines
#   ngspice                                 PCB simulation
#   libheif-examples, libraw-bin            HEIC + camera RAW decode
#     (the Debian packages .dev/scripts/provision-tools.ts names)
#   ghostscript, python3                    illustrator/PDF, KiCad scripts
#   fontconfig + Noto/DejaVu/Liberation     document/image rendering fonts;
#     Noto is the server type engine's default family (illustrator-text.ts
#     registry paths noto/NotoSans-*.ttf) — without fonts-noto-core shaping
#     silently falls back to DejaVu, whose diacritic contours extrude to a
#     non-manifold mesh (blender-smoke text check, same note in ci.yml)
# Pandoc + Typst are pinned release downloads, matching
# .dev/ops/ensure-stack.sh (versions in .dev/ops/defaults.sh; pandoc
# also in packages/server/src/document-tools.ts PANDOC_VERSION) —
# Debian's pandoc predates the typst writer the document pipeline
# needs. Blender/KiCad/LibreDWG stay out: huge or unpackaged in
# Debian, and every call site degrades fail-soft without them.
ARG PANDOC_VERSION=3.8.2.1
ARG TYPST_VERSION=0.15.1
ARG TARGETARCH
RUN set -eu; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      ca-certificates curl xz-utils \
      git openssh-client ripgrep unzip \
      ffmpeg ngspice libheif-examples libraw-bin \
      ghostscript python3 \
      fontconfig fonts-noto-core fonts-dejavu-core fonts-liberation; \
    case "$TARGETARCH" in \
      amd64) pandoc_arch=linux-amd64; typst_target=x86_64-unknown-linux-musl ;; \
      arm64) pandoc_arch=linux-arm64; typst_target=aarch64-unknown-linux-musl ;; \
      *) echo "unsupported TARGETARCH: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    mkdir -p /opt/dockflow/tools; \
    curl -fsSL -o /tmp/pandoc.tar.gz \
      "https://github.com/jgm/pandoc/releases/download/${PANDOC_VERSION}/pandoc-${PANDOC_VERSION}-${pandoc_arch}.tar.gz"; \
    tar -xzf /tmp/pandoc.tar.gz -C /opt/dockflow/tools; \
    curl -fsSL -o /tmp/typst.tar.xz \
      "https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-${typst_target}.tar.xz"; \
    tar -xJf /tmp/typst.tar.xz -C /opt/dockflow/tools; \
    ln -s "/opt/dockflow/tools/pandoc-${PANDOC_VERSION}/bin/pandoc" /usr/local/bin/pandoc; \
    ln -s "/opt/dockflow/tools/typst-${typst_target}/typst" /usr/local/bin/typst; \
    pandoc --version > /dev/null; \
    typst --version > /dev/null; \
    rm -f /tmp/pandoc.tar.gz /tmp/typst.tar.xz; \
    rm -rf /var/lib/apt/lists/*

# The workspace sits one level below a projects directory, like a
# host checkout: the repo selector treats the workspace's parent as
# the sibling-projects folder, so a workspace directly under `/`
# would offer the system directories as repos.
WORKDIR /srv/dockflow/app

# Workspace manifests first so dependency install caches across
# source-only changes. The manifest COPY lines below are generated
# from the root package.json workspaces by
# .dev/scripts/workspace-registry.ts (`bun run workspaces:generate`);
# do not hand-edit them.
COPY package.json bun.lock bunfig.toml ./
COPY packages/client/package.json packages/client/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/framework/package.json packages/framework/package.json
COPY packages/lib/package.json packages/lib/package.json
COPY packages/sdk/package.json packages/sdk/package.json
COPY packages/server/package.json packages/server/package.json
COPY plugins/diagram/package.json plugins/diagram/package.json
COPY plugins/layout/package.json plugins/layout/package.json
COPY plugins/document/package.json plugins/document/package.json
COPY plugins/sheet/package.json plugins/sheet/package.json
COPY plugins/image/package.json plugins/image/package.json
COPY plugins/vector/package.json plugins/vector/package.json
COPY plugins/code/package.json plugins/code/package.json
COPY plugins/terminal/package.json plugins/terminal/package.json
COPY plugins/appearance/package.json plugins/appearance/package.json
COPY plugins/git/package.json plugins/git/package.json
COPY plugins/forge/package.json plugins/forge/package.json
COPY plugins/pcb/package.json plugins/pcb/package.json
COPY plugins/keychain/package.json plugins/keychain/package.json
COPY plugins/3d/package.json plugins/3d/package.json
COPY plugins/preferences/package.json plugins/preferences/package.json
COPY plugins/cad/package.json plugins/cad/package.json
COPY plugins/browser/package.json plugins/browser/package.json
COPY plugins/slide/package.json plugins/slide/package.json
COPY plugins/remote/package.json plugins/remote/package.json
COPY plugins/explorer/package.json plugins/explorer/package.json
COPY plugins/agent/package.json plugins/agent/package.json
COPY plugins/database/package.json plugins/database/package.json
COPY plugins/music/package.json plugins/music/package.json
# The root prepare script runs this file; the install layer has no
# .git, so it no-ops here (git hooks are a clone-only concern) while
# trusted dependency install scripts still run.
COPY .dev/scripts/install-hooks.ts .dev/scripts/install-hooks.ts
RUN bun install --frozen-lockfile

COPY . .

# The server serves the built web client; smokes import server and
# client modules from source, so the image carries both.
RUN bun run build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["bun", "run", "packages/server/src/index.ts"]
