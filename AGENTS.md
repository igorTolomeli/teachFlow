<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# TeachFlow — regras para agentes

TeachFlow é uma plataforma de gestão para professores e profissionais autônomos do esporte
(várias modalidades; aulas individuais e coletivas). Antes de alterar código, leia
`docs/ARCHITECTURE.md` (produto e **regras obrigatórias**, seção 4 — fonte de verdade) e
`docs/DEVELOPMENT.md` (ambiente, Docker, testes e decisões). Para alunos, turmas, aulas, agenda,
presença, recorrência, conflitos e services para IA, leia `docs/OPERATIONAL-CORE.md`. Para
cobranças, pagamentos, saldo e situação financeira, leia `docs/FINANCIAL-CORE.md`. Este arquivo
é um resumo; em caso de dúvida, vale o `ARCHITECTURE.md`.

## Escopo

- Implemente apenas a fase pedida. Não crie funcionalidades falsas, botões sem ação ou dados
  fictícios; itens futuros aparecem desabilitados com "Em breve".
- **Identidade visual congelada:** não altere paleta, tipografia, design system, componentes,
  layouts, sidebar, dashboard, responsividade, ícones ou espaçamentos sem pedido explícito.
- Não troque tecnologias da stack sem justificativa técnica e aprovação.
- Não instale dependências sem necessidade. Use apenas versões estáveis (Prisma fica em 7.x até
  decisão explícita).
- Problemas fora do escopo: explique e proponha a solução; não resolva silenciosamente.

## Arquitetura

- Monólito modular, sem microserviços. Regras de negócio em `src/modules/<domínio>/*.service.ts`,
  acesso a dados em `*.repository.ts`, validação Zod em `*.schemas.ts`.
- Rotas, server actions, páginas e componentes são adaptadores finos; nenhuma regra de negócio em
  React.
- `src/modules` e `src/lib` nunca importam de `src/app` ou `src/components` (ESLint).
- Sem dependências circulares: um módulo usa só o `service` público de outro.
- PostgreSQL é a fonte da verdade; nada de estado de negócio ou filas apenas em memória.
- Nada de regras, enums ou campos específicos de uma modalidade. Modalidades, serviços e locais são
  cadastros da organização; aula individual = aula com capacidade 1.
- TypeScript strict. Proibido `any`, `@ts-ignore` e desativar regras de lint.
- Toda entrada é validada no servidor com Zod, mesmo que o cliente também valide.
- Comentários apenas para restrições que o código não mostra.

## Multi-tenancy e segurança

- Nunca confie em `organizationId` do cliente: resolva o acesso com
  `resolveOrganizationContext` / `requireOrganizationAccess` a partir do `userId` da sessão.
- Toda consulta e mutation de dado de tenant filtra pelo `OrganizationContext` do servidor,
  inclusive em jobs e webhooks.
- Acesso a outra organização responde 404. Todo domínio novo tem testes de isolamento.
- Não altere autenticação, sessões, organizações ou memberships sem necessidade técnica aprovada.
- Use os recursos do Better Auth para autenticação; não implemente auth própria.
- Nunca registre senhas, tokens, cookies, e-mails ou telefones em logs (use `src/lib/logger.ts`).

## Integridade e assíncrono (próximas fases)

- Operações críticas (vagas, presença, lista de espera, aulas, cobranças) em transação, com
  restrições únicas no banco contra duplicidade e lock contra overbooking.
- Datas em `timestamptz` (UTC) + fuso IANA da organização para horários locais e recorrência.
- Dinheiro em centavos (inteiro), nunca `float`.
- Webhooks persistidos antes de processar; eventos idempotentes; retry e reprocessamento.
- Processamento demorado vai para o worker (fila no PostgreSQL), nunca bloqueia HTTP. Não crie o
  worker antes de existir processamento assíncrono real.

## Banco, Docker e testes

- Mudanças de schema sempre via nova migration criada no host (`pnpm db:migrate`). Nunca edite
  migrations aplicadas.
- Nunca rode reset, `TRUNCATE`, `deleteMany()`, `docker compose down -v` ou remoção do volume
  `teachflow_postgres-data` no banco de desenvolvimento. Testes usam apenas `teachflow_test`
  (`db-test`, porta 5441) via `.env.test`; não enfraqueça o guard `_test`.
- O seed é explícito e idempotente; nunca destrutivo.
- O PostgreSQL só é publicado em `127.0.0.1`; túneis apontam apenas para a aplicação (porta 3200).
- Não afirme que testes passaram sem executá-los. Antes de concluir uma tarefa, rode:
  `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm test:e2e`,
  `pnpm build`, `pnpm format:check` (com `pnpm db:test:up` ativo).

## Arquivos

- Não apague arquivos sem autorização. Não versione `.env`.
- `src/generated/prisma` é gerado (`pnpm db:generate`); não edite.
