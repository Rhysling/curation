# syntax=docker/dockerfile:1

# ---- build ----
FROM node:24-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# The build validates env vars. SESSION_SECRET is non-static (read at startup, never inlined),
# so a placeholder is safe here; the real value is a Fly secret checked when the app starts.
RUN SESSION_SECRET=build-placeholder-not-used-at-runtime-0000 npm run build && npm prune --omit=dev

# ---- runtime ----
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./

# PORT, DATA_DIR, BODY_SIZE_LIMIT etc. are set in fly.toml.
EXPOSE 3000
CMD ["node", "build"]
