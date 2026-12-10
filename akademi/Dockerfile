# DİLARA PAK SANAT AKADEMİ – okul yönetim sunucusu. Dış paket yok.
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY client ./client
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data SCHOOL_TZ=Europe/Istanbul COOKIE_SECURE=1
RUN mkdir -p /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "server/server.js"]
