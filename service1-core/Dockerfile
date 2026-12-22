FROM node:22-alpine AS builder
WORKDIR /app

COPY service1-core/package*.json ./
RUN npm ci

COPY service1-core/tsconfig.json ./
COPY service1-core/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV PROTO_PATH=/app/proto/progression.proto
ENV EXPORT_DIR=/data/exports

COPY service1-core/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY service1-core/data ./data
COPY proto/progression.proto ./proto/progression.proto

RUN mkdir -p /data/exports && chown -R node:node /app /data/exports

USER node

EXPOSE 3000
CMD ["node", "dist/index.js"]