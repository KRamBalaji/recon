# syntax=docker/dockerfile:1

# A single image for the API and the built console. The MCP server is stdio-only
# and is meant to run on the host, not in this container.
FROM node:22-bookworm-slim

WORKDIR /app

# Install dependencies first so source edits reuse the cached layer.
COPY package.json package-lock.json ./
COPY web/package.json web/package-lock.json ./web/
RUN npm ci --include=dev \
 && npm --prefix web ci --include=dev

# Build the server types and the React console.
COPY . .
RUN npm run build \
 && npm cache clean --force

# The audit log writes here. The server itself is read-only otherwise.
RUN mkdir -p /app/.recon && chown -R node:node /app
USER node

ENV NODE_ENV=production \
    PORT=4317

EXPOSE 4317

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4317) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
