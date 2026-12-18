# TeachFlow

Plataforma de gestão para professores e profissionais autônomos do esporte (futevôlei, beach
tennis, vôlei, tênis, padel, futebol, natação, funcional, personal trainers e outras modalidades):
turmas e aulas individuais, presença, lista de espera e cobranças.

| Assunto                                                  | Onde                                                   |
| -------------------------------------------------------- | ------------------------------------------------------ |
| Produto, roadmap e **regras arquiteturais obrigatórias** | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)         |
| Docker, variáveis, túnel, banco, testes e decisões       | [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)           |
| Alunos, turmas, aulas, agenda, presença e services de IA | [`docs/OPERATIONAL-CORE.md`](docs/OPERATIONAL-CORE.md) |
| Cobranças, pagamentos, saldo e situação financeira       | [`docs/FINANCIAL-CORE.md`](docs/FINANCIAL-CORE.md)     |
| Regras para agentes de IA                                | [`AGENTS.md`](AGENTS.md)                               |

**Estado atual: Fase 2C.4 (importação de planilhas), aguardando revisão** — além da fundação,
autenticação, multi-tenancy e núcleo operacional (Fases 0, 1 e 2B): cobranças e pagamentos manuais
com saldo derivado, telas, indicadores, gráficos, resumo no painel e importação de Excel/CSV.
WhatsApp, lista de espera e IA ainda não existem.

## Requisitos

- Docker com Docker Compose 2.22+ (Compose Watch).
- Node.js ≥ 24.11 (24 LTS recomendado, `.nvmrc`) e pnpm 12 (`npm install -g pnpm@12`) no host,
  para migrations, seed e testes. As validações desta fase rodaram em Node 26.15.1.

## Primeiros passos

```bash
pnpm install            # dependências no host (migrations, seed, testes, editor)
pnpm setup:env          # cria .env com segredos aleatórios (nunca sobrescreve um .env existente)
pnpm db:up              # sobe o PostgreSQL de desenvolvimento (127.0.0.1:5440) e espera ficar saudável
pnpm db:deploy          # aplica as migrations no banco de desenvolvimento
pnpm db:seed            # opcional: conta demo (SEED_DEMO_EMAIL / SEED_DEMO_PASSWORD do .env)
pnpm dev:docker         # app no Docker com hot reload → http://localhost:3200
```

Alternativa sem o app no Docker: `pnpm dev` (Node no host, mesmo banco e mesma porta). Sem o seed,
crie uma conta em `/cadastro`; o onboarding cria a sua organização.

### Importação inteligente (opcional)

A leitura de `.xlsx` e `.csv` funciona sem IA. Para sugerir mapeamentos de cabeçalhos desconhecidos,
coloque no `.env` (nunca versione a chave):

```bash
OPENAI_API_KEY=sua-chave
OPENAI_IMPORT_MODEL=gpt-6-luna
```

Sem `OPENAI_API_KEY`, ou se a API falhar, a importação segue com regras e mapeamento manual. A
chave fica só no servidor. `.env.local` também não é versionado.

Logs: `docker compose logs -f app`. Parar: `Ctrl+C` no `pnpm dev:docker` e `pnpm db:stop`. Os
dados de desenvolvimento ficam no volume `teachflow_postgres-data` e sobrevivem a paradas e
reconstruções; nunca use `docker compose down -v`. Para acesso externo de testadores via Cloudflare
Quick Tunnel, veja [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md#acesso-externo-com-cloudflare-quick-tunnel).

## Comandos

| Comando                 | O que faz                                                         |
| ----------------------- | ----------------------------------------------------------------- |
| `pnpm dev:docker`       | `db` + `app` no Docker com hot reload (Compose Watch), porta 3200 |
| `pnpm dev`              | Servidor de desenvolvimento no host, porta 3200                   |
| `pnpm build`            | Build de produção                                                 |
| `pnpm start`            | Servidor de produção na porta 3200                                |
| `pnpm lint`             | ESLint sem nenhum aviso tolerado                                  |
| `pnpm typecheck`        | Gera os tipos de rotas do Next e roda `tsc --noEmit`              |
| `pnpm format`           | Prettier (escrita); `pnpm format:check` só verifica               |
| `pnpm test`             | Vitest: testes unitários e de integração                          |
| `pnpm test:unit`        | Somente unitários (sem banco)                                     |
| `pnpm test:integration` | Integração contra o banco de testes (`.env.test`, porta 5441)     |
| `pnpm test:e2e`         | Playwright: build de produção na porta 3201, desktop e mobile     |
| `pnpm check`            | lint + typecheck + testes                                         |
| `pnpm db:up`            | Sobe o PostgreSQL de desenvolvimento (`db`)                       |
| `pnpm db:test:up`       | Sobe o PostgreSQL de testes (`db-test`, perfil `test`)            |
| `pnpm db:stop`          | Para todos os containers (dados de desenvolvimento preservados)   |
| `pnpm db:migrate`       | Cria/aplica migration em desenvolvimento (`prisma migrate dev`)   |
| `pnpm db:deploy`        | Aplica migrations existentes (`prisma migrate deploy`)            |
| `pnpm db:status`        | Situação das migrations                                           |
| `pnpm db:seed`          | Dados de demonstração explícitos e idempotentes (recusa produção) |
| `pnpm db:studio`        | Prisma Studio                                                     |

Antes de integração e E2E, rode `pnpm db:test:up`. Os testes aplicam as migrations e limpam
**somente** o banco `teachflow_test` (porta 5441, em memória); um guard recusa qualquer banco cujo
nome não termine em `_test`. O banco de desenvolvimento nunca é tocado pelos testes. Antes do
primeiro `pnpm test:e2e`, instale o navegador: `pnpm exec playwright install chromium`.

## Portas

Todas publicadas apenas em `127.0.0.1`.

| Serviço                                 | Porta |
| --------------------------------------- | ----- |
| Next.js desenvolvimento (`app` ou host) | 3200  |
| Next.js E2E                             | 3201  |
| PostgreSQL desenvolvimento (`db`)       | 5440  |
| PostgreSQL testes (`db-test`)           | 5441  |

As portas padrão (3000, 5432) já estavam ocupadas nesta máquina; as escolhidas evitam conflito.

## Stack e versões

Todas as versões são estáveis (nenhum canary, beta ou RC).

| Tecnologia                      | Versão      | Observação                                                                                                                                                                                 |
| ------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js (App Router, Turbopack) | 16.5.2      | 16.5.3 existe, mas tinha menos de 24 h e foi bloqueada pela política `minimumReleaseAge` do pnpm 12; contém apenas um backport de ferramenta, sem correção de segurança. Atualizar depois. |
| React / React DOM               | 19.3.1      |                                                                                                                                                                                            |
| TypeScript (strict)             | 6.0.3       | TypeScript 7 ainda não é suportado por `typescript-eslint` / `eslint-config-next` (exigem < 6.1).                                                                                          |
| Tailwind CSS                    | 4.3.5       | Com `@tailwindcss/turbopack` 4.3.5.                                                                                                                                                        |
| shadcn/ui (CLI)                 | 4.24.1      | Base Radix (`radix-ui` 1.9.0), componentes reescritos na identidade TeachFlow. A CLI atual usa o pacote `cn` (0.5.2) no lugar de `clsx` + `tailwind-merge`.                                |
| PostgreSQL                      | 18 (alpine) | Via Docker Compose.                                                                                                                                                                        |
| Imagem do app (dev)             | Node 24     | `node:24-bookworm-slim` (Debian, OpenSSL para o Prisma). Node 24 é a LTS atual; o host pode usar ≥ 24.11.                                                                                  |
| Prisma ORM                      | 7.10.1      | Fixado explicitamente: a tag `latest` do npm aponta para 8.0.0-rc (pré-lançamento). Usa o gerador `prisma-client` e o driver adapter `@prisma/adapter-pg`.                                 |
| Better Auth                     | 1.7.30      | Com `@better-auth/prisma-adapter` 1.7.30.                                                                                                                                                  |
| Zod                             | 4.6.7       |                                                                                                                                                                                            |
| Vitest                          | 5.1.2       |                                                                                                                                                                                            |
| Playwright                      | 1.66.0      |                                                                                                                                                                                            |
| ESLint                          | 10.17.0     | `eslint-config-next` 16.5.2. Os plugins `react`, `import` e `jsx-a11y` ainda declaram peer ESLint ≤ 9 e geram avisos de peer na instalação; lint funciona normalmente.                     |
| Prettier                        | 3.10.3      | Com `prettier-plugin-tailwindcss` 0.8.1.                                                                                                                                                   |
| pnpm                            | 12.29.0     | Fixado em `packageManager`.                                                                                                                                                                |
| Outras                          | —           | `lucide-react` 1.93.0 (ícones), `sonner` 2.0.8 (toasts), `class-variance-authority` 0.7.1, `tw-animate-css` 1.5.0, `dotenv` 18.0.10, `tsx` 4.23.16 (seed), ExcelJS 4.4.0, openai 7.77.0.   |

## Estrutura

```
Dockerfile              imagem de desenvolvimento do app (target dev)
docker-compose.yml      app, db e db-test (perfil test)
prisma/                 schema, migrations e seed
prisma7.config.ts       configuração do Prisma CLI
src/
  app/                  rotas (App Router) — adaptadores finos
    (auth)/             /entrar e /cadastro
    onboarding/         criação da organização (server action)
    (dashboard)/        /painel, /aulas, /turmas, /alunos, /cadastros e /conta (exigem organização)
    api/auth/[...all]/  handler do Better Auth
    api/organizations/  leitura da organização atual / por id, sempre com membership
    api/health/         healthcheck (conexão com o banco), usado pelo Docker
  components/
    ui/                 primitivas (shadcn customizadas)
    shared/             componentes de produto reutilizáveis
    layout/             AppShell, sidebar desktop, navegação inferior mobile
  lib/                  env, banco, auth, erros, logger, utilitários
  modules/              schemas, repository e service (casos de uso) por domínio
    organizations/      organização, membership e professores
    catalog/            modalidades, serviços e locais
    students/           alunos
    lessons/            aulas, conflitos, disponibilidade e presença
    classes/            turmas, matrículas e geração de aulas
    financial/          cobranças, pagamentos, saldo e situação financeira
  generated/prisma/     Prisma Client gerado (não versionado)
  proxy.ts              checagem otimista de cookie nas rotas protegidas
tests/
  unit/  integration/  e2e/  support/
```
