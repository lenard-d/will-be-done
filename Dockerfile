# Stage 1: Build the Vite application using pnpm
FROM node:24-alpine AS builder
# Set the working directory
WORKDIR /app
# Git is required for git-based pnpm dependencies.
RUN apk add --no-cache git
# Copy package.json files
COPY package.json ./
COPY pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json ./apps/web/
COPY apps/api/package.json ./apps/api/
COPY apps/slices/package.json ./apps/slices/
# Install only the packages used by the web/api image. A root workspace install
# also runs install scripts for unrelated apps such as apps/desktop.
RUN corepack enable && pnpm --filter @will-be-done/web... --filter @will-be-done/api... install --frozen-lockfile
# Copy only the workspaces used by this image. Keeping the build context scoped
# prevents unrelated local artifacts (for example Rust targets) from being sent
# to the remote builder.
COPY apps/web ./apps/web
COPY apps/api ./apps/api
COPY apps/slices ./apps/slices
# Build the application using pnpm
# Assumes your build script is named "build" in package.json
WORKDIR /app/apps/web
RUN pnpm exec vite build
WORKDIR /app
# Bun follows symlinks with statx, which kernels older than 4.11 (e.g. Synology
# DSM) lack, so ship the API with a flat, symlink-free production node_modules.
RUN pnpm --filter @will-be-done/api deploy --prod \
  --config.inject-workspace-packages=true --config.node-linker=hoisted /prod/api

# Stage 2: Create Bun runtime image
# Keep in sync with .bun-version.
FROM oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645 AS runner
WORKDIR /app

COPY --from=builder /prod/api /app/apps/api
# Copy the built static files to the public directory
COPY --from=builder /app/apps/web/dist /app/apps/api/public

# Create default storage directory and keep the external wbd wrapper path.
RUN mkdir -p /app/tools /var/lib/will-be-done/db \
  && ln -s /app/apps/api/tools/wbd-agent-cli.ts /app/tools/wbd-agent-cli.ts \
  && chmod +x /app/apps/api/tools/wbd \
  && ln -s /app/apps/api/tools/wbd /usr/local/bin/wbd

ENV WBD_STORAGE_PATH=/var/lib/will-be-done
ENV WBD_DB_PATH=/var/lib/will-be-done/db

EXPOSE 3000

# Start Bun server
CMD ["bun", "--preload", "/app/apps/api/src/instrument.ts", "/app/apps/api/src/start.ts"]
