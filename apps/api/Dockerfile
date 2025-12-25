# API/worker image with puppeteer dependencies for WhatsApp Web
FROM node:20-bullseye-slim AS base

ENV NODE_ENV=production
WORKDIR /app

# Install chromium + fonts for puppeteer/whatsapp-web.js
RUN apt-get update && \
    apt-get install -y ca-certificates wget gnupg curl && \
    apt-get install -y \
      chromium \
      chromium-common \
      chromium-driver \
      fonts-liberation \
      libnss3 \
      libatk-bridge2.0-0 \
      libx11-xcb1 \
      libxcomposite1 \
      libxcursor1 \
      libxdamage1 \
      libxi6 \
      libxtst6 \
      libxrandr2 \
      libgbm1 \
      libasound2 \
      libatk1.0-0 \
      libgtk-3-0 \
      libcups2 \
      libdrm2 \
      libdbus-1-3 \
      libxcb1 \
      libxss1 \
      libxshmfence1 \
      libglib2.0-0 \
      libnspr4 \
      libx11-6 \
      libx11-xcb1 \
      libxkbcommon0 \
      libpango-1.0-0 \
      libpangocairo-1.0-0 \
      libatspi2.0-0 \
      libgdk-pixbuf-2.0-0 \
      libxext6 \
      libwayland-client0 \
      libwayland-server0 \
      libxinerama1 && \
    rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Install pnpm
RUN npm install -g pnpm

# Copy workspace manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/ui/package.json packages/ui/package.json

# Install deps
RUN pnpm install --frozen-lockfile

# Build API
COPY . .
RUN pnpm --filter api build

EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
