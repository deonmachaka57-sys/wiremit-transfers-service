# Multi-stage build:
#   test       - all dependencies plus tests, used by `docker compose run --rm tests`
#   production - only what the API needs to run (the default, last stage)

FROM node:22-alpine AS base
WORKDIR /app
# Copy only the package files first, so Docker can reuse the cached
# `npm ci` layer when only the code changes.
COPY package.json package-lock.json ./

FROM base AS test
RUN npm ci
COPY src ./src
COPY db ./db
COPY tests ./tests
CMD ["npm", "test"]

FROM base AS production
ENV NODE_ENV=production
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
# Run as the image's built-in non-root user, not as root.
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "src/server.js"]