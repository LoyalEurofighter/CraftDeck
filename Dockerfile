# Stage 1: Build React Frontend
FROM node:22-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# Stage 2: Runtime (Java 25 + Java 21 + Java 17 JRE, optional Java 8 JRE + Node.js 22)
FROM eclipse-temurin:25-jre-jammy

ARG BUILD_COMMIT=unknown
ARG INSTALL_JAVA_8=false
ENV BUILD_COMMIT=${BUILD_COMMIT}
ENV DEBIAN_FRONTEND=noninteractive
ENV JAVA_25_BIN=/opt/java/openjdk/bin/java

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    gnupg \
    procps \
    tar \
    gzip \
    wget \
  && mkdir -p /etc/apt/keyrings \
  && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
  && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list \
  && wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor -o /etc/apt/keyrings/adoptium.gpg \
  && echo "deb [signed-by=/etc/apt/keyrings/adoptium.gpg] https://packages.adoptium.net/artifactory/deb jammy main" > /etc/apt/sources.list.d/adoptium.list \
  && apt-get update && apt-get install -y --no-install-recommends \
    nodejs \
    temurin-21-jre \
    temurin-17-jre \
  && if [ "$INSTALL_JAVA_8" = "true" ]; then apt-get install -y --no-install-recommends temurin-8-jre; fi \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev

COPY backend/src ./backend/src
COPY --from=frontend-build /build/frontend/dist ./frontend/dist

# Ensure /tmp upload dir and mount points are writable by non-root UIDs
RUN mkdir -p /tmp/craftdeck-uploads /home/craftdeck/servers /home/craftdeck/backups /home/craftdeck/data /host-home \
  && chmod -R 777 /tmp/craftdeck-uploads /home/craftdeck

ENV PORT=4040
ENV DATA_DIR=/home/craftdeck/data
ENV SERVERS_DIR=/home/craftdeck/servers
ENV BACKUPS_DIR=/home/craftdeck/backups
ENV BACKUP_BROWSE_ROOT=/host-home

EXPOSE 4040 25565

CMD ["node", "backend/src/index.js"]
