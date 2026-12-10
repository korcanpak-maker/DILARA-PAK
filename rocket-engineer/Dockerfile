# Rocket Engineer – game server (single-player + online). No npm dependencies.
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY data ./data
COPY locales ./locales
COPY src ./src
COPY server ./server
COPY client ./client
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data TICK_MS=5000
RUN mkdir -p /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1
CMD ["node", "server/server.js"]
