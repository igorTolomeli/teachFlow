# syntax=docker/dockerfile:1

# Imagem de DESENVOLVIMENTO do TeachFlow (target `dev`), usada pelo serviço `app`
# do docker-compose.yml. Não é uma imagem de produção: veja docs/DEVELOPMENT.md.

ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-bookworm-slim AS base
# OpenSSL é exigido pelo schema engine do Prisma (`prisma migrate`).
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
# Mesma versão de `packageManager` no package.json.
RUN npm install -g pnpm@12.29.0
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN chown node:node /app
USER node

FROM base AS deps
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml prisma7.config.ts ./
COPY --chown=node:node prisma/schema.prisma prisma/schema.prisma
# --frozen-lockfile: instala exatamente o pnpm-lock.yaml; o postinstall gera o Prisma Client.
RUN --mount=type=cache,id=teachflow-pnpm-store,target=/home/node/.local/share/pnpm/store,uid=1000,gid=1000 \
  pnpm install --frozen-lockfile

FROM deps AS dev
COPY --chown=node:node . .
EXPOSE 3200
CMD ["pnpm", "exec", "next", "dev", "--hostname", "0.0.0.0", "--port", "3200"]
