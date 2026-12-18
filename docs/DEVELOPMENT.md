# Desenvolvimento

Guia operacional do TeachFlow. Fontes de cada assunto:

- **Regras obrigatórias** (camadas, multi-tenancy, integridade, assíncrono, identidade visual):
  [`ARCHITECTURE.md`](ARCHITECTURE.md), seção 4.
- **Início rápido, comandos, portas e versões:** [`../README.md`](../README.md).
- **Este documento:** como o ambiente funciona (Docker, variáveis, túnel, banco, testes) e as
  decisões de implementação.
- **Núcleo operacional** (alunos, cadastros, turmas, aulas, agenda, presença, recorrência,
  conflitos e services para IA): [`OPERATIONAL-CORE.md`](OPERATIONAL-CORE.md).
- **Núcleo financeiro** (cobranças, pagamentos, saldo, situação, telas e indicadores): [`FINANCIAL-CORE.md`](FINANCIAL-CORE.md).

## Ambiente de desenvolvimento

Há dois modos equivalentes. Ambos usam o mesmo banco `db` (volume persistente) e a mesma porta
3200; rode **um de cada vez**.

| Modo                          | Comando                   | Quando usar                                       |
| ----------------------------- | ------------------------- | ------------------------------------------------- |
| Tudo no Docker (`app` + `db`) | `pnpm dev:docker`         | Ambiente reproduzível, sem Node instalado no host |
| Node no host, banco no Docker | `pnpm db:up` e `pnpm dev` | Fast Refresh mais rápido; depuração no editor     |

### Serviços do Docker Compose

| Serviço   | Função                                         | Porta no host    | Dados                            |
| --------- | ---------------------------------------------- | ---------------- | -------------------------------- |
| `app`     | Next.js em modo desenvolvimento (imagem `dev`) | `127.0.0.1:3200` | nenhum (código vem do host)      |
| `db`      | PostgreSQL 18 de desenvolvimento               | `127.0.0.1:5440` | volume `teachflow_postgres-data` |
| `db-test` | PostgreSQL dos testes (perfil `test`)          | `127.0.0.1:5441` | `tmpfs` (apagado ao parar)       |
| `worker`  | Reservado para a Fase 4; ainda não existe      | —                | —                                |

- O `app` fala com o banco pela rede interna do Compose (`db:5432`). O Compose sobrescreve o
  `DATABASE_URL` do `.env` (que aponta para `localhost:5440`, usado pelo host).
- As portas são publicadas apenas em `127.0.0.1`: nada fica acessível pela rede local. O banco
  publica a porta só para ferramentas do host (migrations, Studio, `pnpm dev` no host).
- `app` só inicia depois que `db` está saudável. Seu healthcheck chama `GET /api/health`, que
  executa `SELECT 1` e responde `{"status":"ok"}` (200) ou `{"status":"unavailable"}` (503), sem
  detalhes. Essas chamadas não aparecem no log de requisições.

### Imagem `dev` e hot reload

- `Dockerfile`, target `dev`: Node 24 (Debian slim, com OpenSSL para o Prisma), pnpm fixado na
  versão do `packageManager`, dependências instaladas com `pnpm install --frozen-lockfile` (o
  `postinstall` gera o Prisma Client dentro da imagem). Roda como usuário `node`, não root.
- `.dockerignore` mantém fora da imagem `node_modules`, `.next`, o Prisma Client gerado e **todo
  `.env`**. Segredos entram só em tempo de execução, via `env_file`.
- **Hot reload usa Compose Watch** (`docker compose up --watch`, já incluído em `pnpm dev:docker`).
  Bind mounts do Windows não propagam eventos de arquivo de forma confiável para o container, e
  polling é desaconselhado pelo guia do Next.js por custo de CPU. Com o watch:
  - `src/` e `prisma/migrations/` são sincronizados (Fast Refresh em poucos segundos);
  - `next.config.ts` sincroniza e reinicia o container;
  - `package.json`, `pnpm-lock.yaml` e `prisma/schema.prisma` reconstroem a imagem (reinstalam
    dependências e regeneram o Prisma Client).
- Sem `--watch` (`docker compose up -d`), o container roda o código do momento do build. Mudanças
  no `.env` exigem recriar o container: `docker compose up -d app` (ou reiniciar o
  `pnpm dev:docker`).

### Operação do dia a dia

```bash
pnpm dev:docker                         # sobe db + app com hot reload (foreground; Ctrl+C encerra)
docker compose up -d --wait             # alternativa em segundo plano, sem hot reload
docker compose ps                       # estado e saúde dos serviços
docker compose logs -f app              # logs da aplicação (banco: docker compose logs -f db)
docker compose stop                     # para os containers (dados preservados)
pnpm db:stop                            # para todos, inclusive o db-test
docker compose exec app pnpm db:deploy  # aplica migrations pelo container
```

Comandos que **nunca** devem ser usados no ambiente de desenvolvimento, porque apagam o volume ou
o banco: `docker compose down -v`, `docker volume rm teachflow_postgres-data`,
`prisma migrate reset`, `prisma db push --force-reset`. `docker compose down` (sem `-v`) remove só
os containers e preserva os dados.

## Variáveis de ambiente

| Arquivo        | Uso                                   | Versionado               |
| -------------- | ------------------------------------- | ------------------------ |
| `.env.example` | Modelo comentado para desenvolvimento | sim                      |
| `.env`         | Desenvolvimento local (host e Docker) | **não**                  |
| `.env.test`    | Testes de integração e E2E            | sim (sem segredos reais) |
| produção       | Variáveis do provedor de hospedagem   | nunca em arquivo         |

`pnpm setup:env` cria o `.env` a partir do exemplo e gera `BETTER_AUTH_SECRET` e
`SEED_DEMO_PASSWORD`; nunca sobrescreve um `.env` existente. O servidor valida as variáveis com
Zod (`src/lib/env.ts`) e as mensagens de erro nunca exibem valores.

| Variável                                              | Para quê                                                                   |
| ----------------------------------------------------- | -------------------------------------------------------------------------- |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Credenciais do serviço `db` (aplicadas só na criação do volume)            |
| `POSTGRES_HOST_PORT`                                  | Porta do `db` em `127.0.0.1` (padrão 5440)                                 |
| `DATABASE_URL`                                        | Conexão usada no host; o container `app` usa `db:5432` automaticamente     |
| `BETTER_AUTH_SECRET`                                  | Assinatura de cookies e tokens (≥ 32 caracteres)                           |
| `BETTER_AUTH_URL`                                     | URL local da aplicação e origem confiável (`http://localhost:3200`)        |
| `AUTH_RATE_LIMIT_ENABLED`                             | Liga o rate limit de autenticação                                          |
| `AUTH_CLIENT_IP_HEADER`                               | Cabeçalho confiável com o IP do cliente (`cf-connecting-ip` na Cloudflare) |
| `DEV_TUNNEL_HOSTS`                                    | Hostnames de túnel de desenvolvimento (ex.: `*.trycloudflare.com`)         |
| `SEED_DEMO_EMAIL` / `SEED_DEMO_PASSWORD`              | Conta criada por `pnpm db:seed`                                            |
| `LESSON_GENERATION_HORIZON_DAYS`                      | Dias à frente em que as aulas das turmas são geradas (padrão 60; 7 a 366)  |
| `OPENAI_API_KEY` / `OPENAI_IMPORT_MODEL`              | Opcionais. Sem a chave, a importação usa só regras e mapeamento manual     |

As credenciais do PostgreSQL de desenvolvimento são locais (o banco só escuta em `127.0.0.1`). Se
a senha tiver caracteres especiais, codifique-a no `DATABASE_URL`. Trocar `POSTGRES_PASSWORD`
depois que o volume existe **não** altera a senha do banco: mantenha os valores com que o volume
foi criado.

## Acesso externo com Cloudflare Quick Tunnel

Serve para professores testarem o ambiente de desenvolvimento sem publicar infraestrutura. O
`cloudflared` roda **no host Windows**, fora do Docker, e aponta só para a aplicação; o PostgreSQL
nunca é exposto.

1. No `.env`, defina `DEV_TUNNEL_HOSTS="*.trycloudflare.com"` e, para cada testador ter seu
   próprio limite de tentativas de login, `AUTH_CLIENT_IP_HEADER="cf-connecting-ip"`.
2. Suba a aplicação (`pnpm dev:docker` ou `pnpm dev`). Se ela já estava rodando, reinicie-a para
   ler o `.env`.
3. Em outro terminal: `cloudflared tunnel --url http://localhost:3200`
4. Compartilhe a URL `https://<nome>.trycloudflare.com` exibida no terminal.

O que `DEV_TUNNEL_HOSTS` faz (somente fora de produção):

- adiciona os hostnames a `allowedDevOrigins` do Next.js, que por padrão bloqueia assets de
  desenvolvimento e o WebSocket de HMR vindos de outra origem;
- adiciona `https://<host>` às origens confiáveis do Better Auth, exigidas em ações com sessão
  ativa (sair da conta, entrar novamente com cookies). O `*` do Better Auth também aceita
  subdomínios aninhados; ainda assim, só HTTPS com o sufixo configurado é aceito.

Server actions (onboarding) funcionam sem configuração extra, porque o túnel encaminha o host
público. Sem `DEV_TUNNEL_HOSTS`, nada muda em relação ao uso local.

Limitações do Quick Tunnel:

- URL aleatória e nova a cada execução; sem domínio fixo nem garantia de disponibilidade (uso de
  teste, sujeito aos termos da Cloudflare).
- Fica no ar apenas enquanto o comando e a máquina estiverem ligados.
- Qualquer pessoa com a URL acessa a aplicação: compartilhe só com testadores e encerre o túnel ao
  terminar. Os dados são os do banco de desenvolvimento.
- Expõe o servidor de **desenvolvimento** (mais lento, mensagens de erro detalhadas). Não é
  ambiente de produção.
- Os cookies de sessão continuam sem o atributo `Secure`, porque `BETTER_AUTH_URL` é HTTP; a
  conexão do navegador até a Cloudflare é HTTPS.
- Para algo permanente (domínio próprio, controle de acesso, produção) será necessário um túnel
  nomeado, fora do escopo atual.

## Banco de dados

- PostgreSQL 18; Prisma 7 com driver adapter `@prisma/adapter-pg`; client gerado em
  `src/generated/prisma`.
- IDs UUID v7 (`@default(uuid(7)) @db.Uuid`), inclusive nas tabelas do Better Auth
  (`generateId: "uuid"`). Datas sempre `timestamptz`. Tabelas e colunas em `snake_case`.

### Migrations

1. Altere `prisma/schema.prisma` e rode, **no host**, `pnpm db:migrate --name descricao_curta`. O
   arquivo da migration precisa nascer no seu working tree; criado dentro do container, ele não
   voltaria para o host.
2. Revise o SQL gerado. Nunca edite uma migration já aplicada; crie uma nova.
3. Para aplicar migrations existentes: `pnpm db:deploy` (host) ou
   `docker compose exec app pnpm db:deploy`.
4. Com o `pnpm dev:docker` ativo, a mudança no schema reconstrói a imagem e regenera o Prisma
   Client automaticamente.

### Seed

`pnpm db:seed` (no host) é explícito e idempotente: cria a conta demo via Better Auth apenas se o
e-mail não existir e a organização apenas se o usuário não tiver uma. Nunca apaga nem sobrescreve
dados e recusa rodar com `NODE_ENV=production`.

### Preservação dos bancos

- **Desenvolvimento (`db`):** dados no volume nomeado `teachflow_postgres-data`, que sobrevive a
  `stop`, `restart`, `down` e reconstruções da imagem. O nome é fixo no Compose, independente do
  nome do serviço. Nenhum teste ou script do projeto limpa esse banco.
- **Testes (`db-test`):** em memória, recriado vazio a cada inicialização; as migrations são
  aplicadas pelos próprios testes. Não compartilha volume, credenciais nem porta com `db`.
- Antes de qualquer `TRUNCATE`, `tests/support/test-database.ts` exige banco local com nome
  terminado em `_test`; o `playwright.config.ts` faz a mesma verificação antes de subir o servidor
  de E2E.

## Testes

| Camada     | Ferramenta | Onde                | Banco                         |
| ---------- | ---------- | ------------------- | ----------------------------- |
| Unitário   | Vitest     | `tests/unit`        | nenhum                        |
| Integração | Vitest     | `tests/integration` | `teachflow_test` (porta 5441) |
| E2E        | Playwright | `tests/e2e`         | `teachflow_test` (porta 5441) |

- Rode `pnpm db:test:up` antes de integração e E2E; sem ele, os testes param com uma mensagem
  indicando o comando.
- Os testes rodam no host. A integração limpa o banco antes de cada teste e roda em série.
- O E2E faz `next build` + `next start` na porta 3201 com `.env.test` (projetos `desktop` 1440×900
  e `mobile` Pixel 7). Pode rodar junto com o `app` do Docker, pois usa porta e banco próprios.
  Screenshots ficam em `test-results/` (não versionado). Na primeira vez, rode
  `pnpm exec playwright install chromium`.
- `server-only` é substituído por um módulo vazio no Vitest.

## Decisões de implementação

### Organização e membership como módulo próprio

O plugin `organization` do Better Auth não é usado porque o modelo precisa de campos de negócio
(fuso horário, futuramente plano e cobrança), os papéis evoluirão com regras próprias, os casos de
uso precisam ser chamáveis sem HTTP (seed, worker, testes) e o plugin exporia endpoints de convite
e equipe que não existem no produto. O Better Auth segue responsável pela autenticação.

### Autenticação

- E-mail e senha com hash da própria biblioteca; sessões na tabela `sessions` (30 dias, renovadas
  a cada 24 h); cookies `teachflow.*`, `HttpOnly`, `SameSite=Lax`, `Secure` quando
  `BETTER_AUTH_URL` é HTTPS.
- Origens confiáveis: `BETTER_AUTH_URL` e, fora de produção, `DEV_TUNNEL_HOSTS`.
- O cadastro passa por um hook que valida com o mesmo `signUpSchema` do formulário.
- `src/proxy.ts` faz só a checagem otimista do cookie; a autorização real acontece no servidor
  (`requireSession`, `requireOrganizationContext`, `getSessionFromRequest`).
- Ainda não configurados: verificação de e-mail e recuperação de senha (dependem de envio de
  e-mail).

### Rate limit

Persistido no PostgreSQL (`rate_limits`): login 5/min, cadastro 5/10 min, demais rotas de auth
100/min. O cliente é identificado pelo IP de `AUTH_CLIENT_IP_HEADER`. Sem esse cabeçalho, em
desenvolvimento todos contam como `127.0.0.1` e, em produção, compartilham um contador (a
aplicação registra um aviso ao subir). Os testes E2E desativam o rate limit; ele é coberto pelos
testes de integração.

### Next.js

- Next 16 com Turbopack. Leia `node_modules/next/dist/docs/` antes de usar APIs novas.
- `cacheComponents` desativado: as páginas atuais dependem da sessão, e Cache Components exigiria
  `Suspense`/`"use cache"` em toda a árvore sem ganho agora. Reavaliar quando houver páginas
  públicas ou dados cacheáveis.
- `pnpm typecheck` roda `next typegen` antes do `tsc`.
- Cabeçalhos de segurança em `next.config.ts` (nosniff, frame DENY, Referrer-Policy,
  Permissions-Policy).

### Fronteiras entre camadas no lint

O ESLint impede que `src/lib` e `src/modules` importem de `src/app` ou `src/components`. A regra
"sem dependências circulares" ainda é verificada em revisão: `import/no-cycle` foi avaliado e
descartado por elevar o lint de cerca de 5 s para 70 s.

### Núcleo operacional (Fase 2B)

Detalhes em [`OPERATIONAL-CORE.md`](OPERATIONAL-CORE.md). Decisões que afetam o código todo:

- **Dinheiro em centavos (`Int`)**, não `Decimal`: valores em reais cabem com folga em 32 bits
  (até R$ 21 milhões), a aritmética é exata e não depende de bibliotecas de decimal no cliente.
  A conversão de/para texto fica em `src/lib/money.ts`.
- **Telefone:** sem DDI, assume Brasil (`+55`) e acrescenta o 9 em celulares de 8 dígitos; com `+`,
  aceita qualquer país em E.164.
- **Server actions** usam `runAction` (`src/app/(dashboard)/_lib/run-action.ts`): contexto pela
  sessão, service, tradução de `DomainError` para `FormState` e `refresh()` da página.
- **Concorrência** com advisory locks transacionais + `FOR UPDATE` + restrições únicas; nada em
  memória.
- **404 de páginas:** sob o `loading.tsx` do painel, `notFound()` vira "soft 404" (HTTP 200 com
  `noindex`, sem dados de outra organização). Route handlers continuam respondendo 404 real.
- Aviso `DeprecationWarning: Calling client.query() when the client is already executing a query`
  em transações vem do `@prisma/adapter-pg` 7.10 com `pg` 8.23, não do código do projeto.

### Importação de planilhas (Fase 2C.4)

- Tela em `/cadastros/importar`, a partir de Cadastros. O arquivo é lido no servidor (ExcelJS
  4.4.0 para `.xlsx`; CSV próprio). `.xls` é recusado. Limites: 1 MB, 12 abas, 30 colunas e 300
  linhas. Fórmulas e macros não são executadas.
- O mapeamento usa nomes de aba e apelidos de coluna. A OpenAI só entra se `OPENAI_API_KEY`
  existir; o modelo vem de `OPENAI_IMPORT_MODEL` (padrão `gpt-6-luna`). A chamada usa a Responses
  API com saída estruturada e envia só cabeçalhos e amostras mascaradas. Sem a chave, ou se a API
  falhar, a importação segue com regras e ajuste manual.
- A prévia não grava. A confirmação revalida tudo e grava numa transação, reutilizando os services
  de alunos, cadastros, turmas e financeiro. `ImportKey` impede duplicar a mesma linha numa nova
  importação. O arquivo não é persistido.
- Pagamento importado exige confirmação explícita na planilha e o aceite do professor. Valor
  contratado não vira recebimento.

### Núcleo financeiro (Fases 2C.1 a 2C.3)

Detalhes em [`FINANCIAL-CORE.md`](FINANCIAL-CORE.md). Decisões:

- **Saldo e status não são colunas.** `resolveChargeState` deriva pendente, parcial, paga,
  vencida ou cancelada a partir do total, dos pagamentos confirmados e do vencimento no fuso da
  organização. Evita saldo dessincronizado.
- **Pagamentos confirmados não são apagados.** O estorno marca `VOIDED` com data, motivo e a
  membership autenticada; o valor deixa de contar no saldo. A FK do responsável é `RESTRICT`.
- **Sem overpay.** Pagamento acima do saldo restante é recusado. Não há justificativa de negócio
  para crédito nesta fase.
- **Lock da cobrança** (`SELECT … FOR UPDATE`) em pagamento, estorno e cancelamento.
- Telas em `/financeiro`, `/financeiro/nova` e `/financeiro/[id]`; o item Financeiro da
  navegação está ativo no desktop e acessível no celular pela Conta. O card do painel mostra
  o recebido do mês, o saldo em aberto e o vencido.

### Imagem de produção (avaliada, não implementada)

A imagem `dev` não serve para produção (dependências de desenvolvimento, `next dev`). Proposta
para quando houver decisão de hospedagem:

1. Estágio `build`: `pnpm install --frozen-lockfile` e `next build` com `output: "standalone"`.
2. Estágio `runner`: Node slim, usuário não root, apenas `.next/standalone`, `.next/static` e
   `public`; sem dependências de desenvolvimento; `NODE_ENV=production`.
3. Migrations como etapa separada do deploy (`prisma migrate deploy`), nunca no start da aplicação
   web.
4. Segredos do provedor; `BETTER_AUTH_URL` HTTPS; `AUTH_CLIENT_IP_HEADER` definido.

Depende de decisões ainda abertas: provedor de hospedagem, banco gerenciado e se o worker roda na
mesma imagem.

## Design system

A identidade visual está aprovada e congelada (`ARCHITECTURE.md`, seção 5). Referência técnica:

- Tokens em `src/app/globals.css`: paleta `--tf-*` (azul profundo `#142235`, lima `#C7F36B`,
  off-white `#F5F6F1`, grafite `#263447`, azul elétrico `#477BFF`) e tokens semânticos (`primary`,
  `secondary`, `success`, `warning`, `danger`, `info`, `highlight`, `attendance-*`, `sidebar-*`).
- Componentes usam apenas tokens semânticos, nunca hexadecimais diretos.
- Tipografia Manrope com `text-display`, `text-title`, `text-subtitle`, `text-body`,
  `text-caption`, `text-overline`, `text-metric`.
- Mobile-first: navegação inferior abaixo de `lg`, sidebar a partir de `lg`. Alvos de toque ≥ 44 px.
- Estados vazios honestos; funcionalidades futuras aparecem desabilitadas com "Em breve".
- Componentes de produto reutilizáveis em `src/components/shared`: `EmptyState`, campos de
  formulário (`TextField`, `TextAreaField`, `SelectField`), `ActionDialog` (diálogo com server
  action, toast e erros por campo) e badges de status. Primitivas novas: `Textarea` e `Checkbox`.
- Navegação: sidebar com Início, Aulas, Turmas, Alunos, Cadastros e Financeiro, e barra inferior
  móvel com Início, Aulas, Turmas, Alunos e Conta (Cadastros e Financeiro ficam acessíveis pela
  Conta).

## Segurança e logs

- Segredos apenas em variáveis de ambiente.
- `src/lib/logger.ts` emite JSON e mascara chaves sensíveis (senha, token, cookie, sessão, e-mail,
  telefone). Erros são registrados só com nome e mensagem.
- Redirecionamentos pós-login usam `safeRedirectPath` (bloqueia URLs absolutas e `//`).
