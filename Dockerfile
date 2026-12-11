# GigEarn + its Fiber hub in one container (testnet).
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

# Fiber node from the official release, checked against its known hash
ARG FNN_VERSION=v0.10.1
ARG FNN_SHA256=a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7
RUN curl -fsSL -o /tmp/fnn.tar.gz \
    "https://github.com/nervosnetwork/fiber/releases/download/${FNN_VERSION}/fnn_${FNN_VERSION}-x86_64-linux-portable.tar.gz" \
  && echo "${FNN_SHA256}  /tmp/fnn.tar.gz" | sha256sum -c - \
  && tar -xzf /tmp/fnn.tar.gz -C /usr/local/bin fnn fnn-cli \
  && rm /tmp/fnn.tar.gz

WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
CMD ["bash", "deploy/start.sh"]
