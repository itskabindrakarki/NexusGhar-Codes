FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY scripts/build.js ./scripts/build.js
COPY client/ ./client/
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4100
RUN mkdir -p storage .local && chown node:node storage .local
COPY --from=build /app/node_modules/ ./node_modules/
COPY --from=build /app/client/dist/ ./client/dist/
COPY package*.json ./
COPY server/ ./server/
COPY scripts/ ./scripts/
COPY database/ ./database/
USER node
EXPOSE 4100
CMD ["node","server/index.js"]
