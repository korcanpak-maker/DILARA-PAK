# DİLARA PAK SANAT AKADEMİ – okul yönetim sunucusu. Dış paket yok.
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY client ./client
COPY kitaplar ./kitaplar
# kitap PDF'leri git'te yok: kalıcı diskteki /data/kitaplar klasöründe durur (Kitaplık'tan bir kez yüklenir)
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data KITAP_DIR=/data/kitaplar SCHOOL_TZ=Europe/Istanbul COOKIE_SECURE=1
RUN mkdir -p /data/kitaplar
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "server/server.js"]
