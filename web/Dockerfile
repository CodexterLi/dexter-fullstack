# Frontend image: static SPA served by nginx. Build context is web/:
#   docker build -f web/Dockerfile web      (or `make docker-web` at the repository root)

# Build stage. The output is platform-independent static files, so it runs on the
# build machine's native platform even when the target is linux/arm64 (no QEMU).
FROM --platform=$BUILDPLATFORM node:26-alpine AS builder

WORKDIR /build

# pnpm comes from corepack, pinned by "packageManager" in package.json.
# Node 25+ no longer bundles corepack, so install it from npm first.
RUN npm install -g corepack && corepack enable

# Install dependencies first so source edits keep this layer cached
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Same-origin deployment: VITE_API_BASE_URL stays empty and the SPA calls /api on
# its own host (traefik routes /api and /health to server, see deploy/traefik).
COPY . .
RUN pnpm build

# Runtime stage
FROM nginx:1.31-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /build/dist /usr/share/nginx/html

EXPOSE 80
