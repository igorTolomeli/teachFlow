# TeachFlow — Documento de Arquitetura e Escopo Técnico

**Versão:** 1.5  
**Data:** 18/12/2026  
**Status:** Fases 0, 1 e 2B concluídas. Fases 2C.1 a 2C.4 (financeiro, telas, indicadores e importação) em revisão.

**Histórico**
- 1.0 — Documento base do MVP.
- 1.1 — Posicionamento multimodalidade; regras arquiteturais obrigatórias (camadas, multi-tenancy, integridade, assíncrono); domínios futuros; identidade visual congelada; ambiente Docker.
- 1.2 — Núcleo financeiro (Fase 2C.1): cobranças, pagamentos manuais, saldo derivado e estorno.
- 1.3 — Interface do módulo financeiro (Fase 2C.2): listagem, criação, pagamentos, cancelamento, estorno e seção no aluno.
- 1.4 — Indicadores financeiros (Fase 2C.3): recebimentos, saldos, gráficos e resumo no painel.
- 1.5 — Importação inteligente de planilhas (Fase 2C.4): leitura, mapeamento, prévia e gravação idempotente.

---

## 1. Visão do produto

O TeachFlow é uma plataforma SaaS de gestão para **professores e profissionais autônomos do esporte**.

O objetivo é reduzir o trabalho operacional do professor, principalmente na organização das aulas, confirmação de presença, controle de vagas, lista de espera e acompanhamento financeiro.

O WhatsApp será uma das principais interfaces de interação com os alunos. O professor administra a operação pelo TeachFlow, enquanto os alunos poderão confirmar ou recusar presença diretamente pelas mensagens e enquetes enviadas.

### Posicionamento

O produto **não é exclusivo de uma modalidade**, mas também **não é uma plataforma genérica** para professores de qualquer disciplina. O foco é o esporte e a atividade física.

Modalidades contempladas, entre outras:
- Futevôlei.
- Beach tennis.
- Vôlei de quadra e de praia.
- Tênis.
- Padel.
- Futebol.
- Natação.
- Treinamento funcional.
- Personal trainers.
- Outras modalidades esportivas.

O sistema deve suportar professores que:
- Trabalham com uma ou várias modalidades.
- Dão aulas individuais e coletivas.
- Atendem em locais diferentes (arenas, quadras, praias, academias, piscinas, condomínios, domicílio).
- Cobram em formatos diferentes (mensalidade, pacote de aulas, aula avulsa).

A arquitetura deve ser flexível para essas modalidades **sem introduzir complexidade desnecessária ou regras específicas prematuras**. O futevôlei foi a modalidade de origem do produto e continua sendo um caso de uso de referência, não um pressuposto do modelo.

### Problema que queremos resolver

Atualmente, muitos professores organizam suas aulas usando uma combinação de:
- Grupos de WhatsApp.
- Enquetes manuais.
- Planilhas.
- Anotações de mensalidades.
- Controle manual de vagas e listas de espera.

Isso gera trabalho repetitivo, informações espalhadas e risco de erros na organização das turmas e agendas.

### Proposta de valor

**TeachFlow: menos trabalho organizando aulas, mais tempo ensinando.**

---

## 2. Público-alvo e usuários

### Usuário principal: professor

O professor (ou profissional autônomo do esporte) é o usuário pagante e responsável pela operação.

Ele poderá:
- Criar e administrar turmas e atendimentos individuais.
- Cadastrar alunos.
- Vincular alunos a uma ou mais turmas.
- Configurar horários, locais e capacidade.
- Consultar aulas e presenças.
- Enviar enquetes manualmente.
- Configurar o envio automático de enquetes.
- Acompanhar confirmações e lista de espera.
- Controlar mensalidades, pacotes e pagamentos.

### Usuário secundário: aluno

No MVP, o aluno não terá uma conta no TeachFlow.

Ele poderá:
- Receber enquetes e mensalidades pelo WhatsApp.
- Confirmar presença.
- Informar que não participará da aula.

O sistema identificará o aluno pelo número de telefone associado ao cadastro.

Não exigir login, instalação ou acesso ao dashboard para o aluno faz parte da proposta do produto.

### Estrutura organizacional

O sistema é multi-tenant desde o início (regras na seção 4.4).

Cada professor terá uma organização, que é o limite de isolamento dos seus dados.

A estrutura deverá permitir, no futuro:
- Mais de um usuário na mesma organização.
- Proprietário e colaboradores.
- Diferentes níveis de permissão.
- Professores trabalhando em uma mesma operação (ex.: uma escola com vários professores).

No MVP, o fluxo principal é de um professor proprietário por organização. O banco usa organizações e memberships, evitando associar dados de negócio diretamente ao usuário autenticado.

---

## 3. Escopo funcional do MVP

### 3.1 Autenticação e organização — implementado (Fases 0 e 1)

- Cadastro de professor.
- Login e logout.
- Sessões persistentes e seguras.
- Recuperação de senha preparada na arquitetura (ainda não configurada: depende de envio de e-mail).
- Criação da organização no onboarding.
- Isolamento de dados por organização.
- Autorização validada no servidor.

> As seções 3.2 a 3.5 e o registro de presença da 3.6 estão implementados (Fase 2B). Referência
> técnica: [`OPERATIONAL-CORE.md`](OPERATIONAL-CORE.md).

### 3.2 Alunos — implementado (Fase 2B)

- Cadastro de aluno.
- Nome.
- Telefone normalizado com código do país.
- Status ativo/inativo.
- Observações internas opcionais.
- Vínculo com uma ou mais turmas e com atendimentos individuais.
- Histórico de participação nas aulas.
- Identificação de telefone duplicado dentro da organização.

Um aluno poderá participar de várias turmas e modalidades. A relação entre alunos e turmas deverá ser explícita, com status de matrícula e datas relevantes.

### 3.3 Modalidades, serviços e locais — implementado (Fase 2B)

- **Modalidade:** cadastro da organização (ex.: "Beach tennis", "Natação"). O professor escolhe as que oferece. Não é uma lista fixa no código.
- **Serviço/atividade:** o que o professor oferece (ex.: "Aula particular 60 min", "Turma iniciante", "Avaliação funcional"), com modalidade, formato (individual ou coletivo), duração padrão e capacidade padrão.
- **Local de atendimento:** onde as aulas acontecem, com endereço opcional e fuso horário herdado da organização, salvo exceção explícita.

Esses cadastros existem para organizar e filtrar a operação. Eles não devem carregar regras de negócio específicas de uma modalidade.

### 3.4 Turmas — implementado (Fase 2B), exceto WhatsApp e automação

Cada turma terá:
- Nome.
- Descrição opcional.
- Modalidade/serviço.
- Local de realização.
- Capacidade máxima.
- Alunos vinculados.
- Horários recorrentes.
- Grupo de WhatsApp associado (opcional).
- Configuração de automação das enquetes.
- Status ativo/inativo.

A turma representa a configuração recorrente de uma atividade coletiva. Ela não deve ser confundida com uma aula específica.

### 3.5 Aulas e agendamentos — implementado (Fase 2B)

Uma aula representa uma ocorrência concreta em uma data e horário.

Exemplos:

Turma: Futevôlei intermediário  
Horário recorrente: terça e quinta, às 19h  
Aula: 22/12/2026, às 19h

Aula individual: Tênis — aula particular com um aluno, 23/12/2026, às 7h, na Quadra 2

O sistema deverá:
- Gerar ou disponibilizar as ocorrências das aulas recorrentes.
- Permitir aulas avulsas e individuais, sem exigir uma turma.
- Permitir consultar aulas futuras e passadas.
- Permitir cancelamento e remarcação.
- Controlar a capacidade por aula.
- Manter o histórico de presenças.
- Permitir ações manuais do professor.

A geração de aulas deverá ser idempotente: executar a rotina mais de uma vez não pode criar ocorrências duplicadas.

### 3.6 Presença e lista de espera

**Implementado (Fase 2B):** registro da presença real pelo professor — `PRESENT`, `ABSENT`,
`EXCUSED` ou não registrada — por aluno agendado e por aula, com histórico e taxa de frequência
por aluno e por turma. Os estados abaixo descrevem a **confirmação prévia** (WhatsApp e lista de
espera) e serão um estado separado, nas próximas fases.

Cada aluno participante poderá ter um estado de presença por aula.

Estados previstos:

- `PENDING`: ainda não respondeu.
- `CONFIRMED`: confirmou presença e possui vaga.
- `WAITLISTED`: confirmou, mas não há vaga disponível.
- `DECLINED`: informou que não irá.

Regras:
- A capacidade é calculada por aula.
- Apenas alunos ativos e matriculados/agendados podem ocupar vagas.
- A confirmação respeita a ordem de processamento válida dos eventos.
- Quando uma vaga for liberada, o primeiro aluno elegível da lista de espera deverá ser promovido automaticamente.
- A promoção deverá ocorrer de forma transacional.
- Alterações manuais feitas pelo professor deverão respeitar as mesmas regras de capacidade.
- O sistema deverá permitir que o professor consulte quem confirmou, quem não vai, quem ainda não respondeu e quem está na lista de espera.

A ordem da lista de espera deverá ser determinística, usando o momento da confirmação válida e um identificador estável como critério de desempate.

Aulas individuais usam as mesmas regras com capacidade 1; não devem ganhar um fluxo paralelo.

### 3.7 Enquetes de WhatsApp

O WhatsApp será uma integração fundamental do produto.

O professor poderá:
- Enviar uma enquete manualmente para uma aula.
- Configurar envio automático por turma.
- Ativar ou desativar a automação.
- Pausar e reativar a automação.
- Definir antecedência ou horário de envio.
- Consultar o histórico de enquetes enviadas.

A automação será configurável por turma.

#### Regras obrigatórias

1. O envio manual deverá funcionar independentemente da automação.
2. O agendamento automático será opcional.
3. Cada turma terá seu próprio controle de automação.
4. O professor poderá pausar a automação sem excluir sua configuração.
5. A rotina automática não poderá enviar duas enquetes para a mesma aula por causa de reexecução ou concorrência.
6. Se uma enquete já tiver sido enviada manualmente para uma aula, o agendador não deverá enviar outra automaticamente.
7. O professor poderá enviar outra enquete manualmente, se necessário.
8. Todas as enquetes relacionadas à mesma aula deverão atualizar a mesma situação de presença.
9. O histórico de enquetes será preservado. Reenviar uma enquete não poderá invalidar as respostas da enquete anterior.
10. Respostas repetidas do mesmo evento não poderão duplicar confirmações ou alterar indevidamente a ordem da lista de espera.

#### Modelo de estado

O estado atual da presença deve ficar separado do histórico das enquetes.

Uma aula poderá ter várias enquetes. Cada enquete terá seu próprio identificador, identificador externo do provedor, opções e histórico de envio.

Uma resposta válida a qualquer enquete associada àquela aula poderá atualizar a presença do aluno, desde que seja possível identificar corretamente a enquete, a opção e o aluno.

#### Limitações da integração

A integração inicial será feita por meio de um adaptador de provedor de WhatsApp, com Evolution API como primeira implementação candidata.

A arquitetura não deverá depender diretamente dos formatos internos da Evolution API.

Antes de implementar o envio e o recebimento de enquetes em grupos, será necessário validar:
- Suporte da versão escolhida da Evolution API.
- Formato dos eventos de webhook.
- Identificação de participantes.
- Identificação de votos e alterações de votos.
- Diferenças entre números de telefone, JIDs e LIDs.
- Limitações da versão do WhatsApp utilizada.

Não assumir que a API oficial da Meta permite reproduzir todos os recursos de enquetes em grupos comuns. Essa compatibilidade deverá ser reavaliada quando a integração for implementada.

### 3.8 Webhooks e processamento de eventos

Essa parte deverá ser construída com cuidado desde o início. As diretrizes gerais estão na seção 4.8.

O recebimento de um webhook não pode depender de o servidor estar permanentemente disponível durante todo o processamento.

Fluxo obrigatório:

1. Receber o webhook.
2. Validar a origem e o formato.
3. Persistir o payload original e os metadados.
4. Registrar o identificador do evento ou uma chave de deduplicação.
5. Retornar uma resposta HTTP adequada ao provedor.
6. Processar o evento de forma assíncrona.
7. Atualizar a presença em uma transação.
8. Registrar sucesso, falha ou necessidade de reprocessamento.

Requisitos:
- Persistência do payload original.
- Idempotência.
- Deduplicação.
- Retry com backoff.
- Controle de tentativas.
- Registro de erros.
- Possibilidade de reprocessamento.
- Proteção contra eventos fora de ordem.
- Tratamento de eventos desconhecidos sem derrubar o processamento.

### 3.9 Financeiro

> A modelagem, a persistência, as regras, as telas e os indicadores do professor estão
> implementados (Fases 2C.1 a 2C.3). Geração de mensalidades e gateway ficam para as próximas
> etapas. Referência técnica: [`FINANCIAL-CORE.md`](FINANCIAL-CORE.md).

O financeiro inicial será simples e manual.

Funcionalidades:
- Configurar o valor cobrado (por turma, serviço ou aluno).
- Gerar cobranças por aluno e competência (mensalidade) ou por pacote/aula avulsa.
- Registrar pagamento manual.
- Consultar pagamentos pendentes.
- Consultar cobranças pagas e atrasadas.
- Consultar histórico por aluno.
- Exibir indicadores simples no dashboard.

O MVP começa pela mensalidade. O modelo não pode impedir pacotes de aulas e aulas avulsas, que são formatos comuns em aulas individuais.

Valores deverão ser armazenados em centavos (inteiro), nunca em ponto flutuante (seção 4.6).

A geração de cobranças deverá ser idempotente e transacional.

Não implementar no MVP:
- Integração PIX.
- Cobrança automática.
- Gateway de pagamento.
- Assinaturas do próprio TeachFlow.
- Emissão fiscal.

O financeiro será independente do fluxo de confirmação de presença.

### 3.10 Dashboard

O dashboard deverá priorizar a operação diária.

Informações principais:
- Próximas aulas.
- Aulas de hoje.
- Alunos confirmados.
- Vagas disponíveis.
- Lista de espera.
- Enquetes enviadas.
- Pagamentos pendentes.

As informações deverão ser úteis e acionáveis, evitando excesso de gráficos e indicadores decorativos.

---

## 4. Arquitetura técnica

As regras desta seção são **obrigatórias** para toda implementação futura. Desvios exigem justificativa técnica e aprovação explícita.

### 4.1 Direção arquitetural

Adotar um **monólito modular**. Não criar microserviços nesta fase.

O sistema é uma aplicação principal com módulos de domínio bem definidos. Processos adicionais (como o worker, seção 4.8) reutilizam o mesmo código e os mesmos módulos; não são serviços independentes.

Camadas e responsabilidades:

| Camada | Onde | Responsabilidade |
|---|---|---|
| Apresentação | `src/app` (páginas, layouts, route handlers, server actions), `src/components` | Ler a sessão, chamar casos de uso, traduzir resultados para HTTP/UI |
| Casos de uso e regras de negócio | `src/modules/<domínio>/*.service.ts` | Validar entrada, aplicar regras, orquestrar transações |
| Acesso a dados | `src/modules/<domínio>/*.repository.ts` | Consultas Prisma, sempre filtradas pelo contexto da organização |
| Validação | `src/modules/<domínio>/*.schemas.ts` | Schemas Zod reutilizados no cliente (feedback) e **sempre** no servidor |
| Infraestrutura compartilhada | `src/lib` | Banco, autenticação, env, logger, erros, utilitários sem regra de negócio |
| Integrações externas (futuro) | `src/modules/<integração>` com adaptadores | Traduzir formatos de terceiros para tipos do domínio |

Regras:
- **Backend independente do frontend.** `src/modules` e `src/lib` nunca importam de `src/app` ou `src/components` (verificado pelo ESLint). Decisões visuais não alteram regras de negócio, e vice-versa.
- **Regras de negócio não ficam em componentes React**, route handlers ou server actions. Esses são adaptadores finos.
- **PostgreSQL é a fonte da verdade.** Estado de negócio nunca vive apenas em memória, cache ou cliente.
- **Prisma é o ORM.** SQL parametrizado é permitido dentro de transações para locks e consultas específicas, encapsulado no repository e coberto por testes.
- **Zod valida toda entrada** que atravessa uma fronteira (HTTP, formulário, webhook, variável de ambiente, payload de fila).
- **TypeScript strict**, sem `any`, `@ts-ignore` ou desativação de regras de lint.
- **Sem dependências circulares entre módulos.** A dependência entre domínios é explícita e unidirecional: um módulo usa apenas o `service` público de outro, nunca seu repository ou detalhes internos. Se dois módulos precisam um do outro, a regra compartilhada deve ir para um terceiro módulo ou o fluxo deve ser invertido (evento/fila).
- **Integrações externas ficam atrás de adaptadores.** O domínio não conhece formatos de payload de terceiros.
- **Erros de domínio** são tipados (`src/lib/errors.ts`) e traduzidos para HTTP em um único ponto.

### 4.2 Stack definida

| Camada | Tecnologia |
|---|---|
| Linguagem | TypeScript (strict) |
| Framework web | Next.js App Router |
| UI | React |
| Estilização | Tailwind CSS 4 |
| Componentes | shadcn/ui customizado na identidade TeachFlow |
| Banco | PostgreSQL |
| ORM | Prisma ORM 7 estável |
| Validação | Zod |
| Autenticação | Better Auth, com sessão persistida no banco |
| Testes unitários e de integração | Vitest |
| Testes de interface | Playwright |
| WhatsApp | Adaptador com Evolution API |
| Jobs | Worker com fila persistida no PostgreSQL |
| Ambiente local | Docker Compose |
| Gerenciador de pacotes | pnpm |

Utilizar versões estáveis, suportadas e compatíveis. Não instalar versões beta, RC, canary ou insiders. As versões em uso e suas justificativas ficam no `README.md`.

Antes de atualizar dependências, verificar as instruções oficiais, principalmente para Next.js, Prisma e Better Auth.

### 4.3 Organização de pastas

A estrutura deve refletir o código real. Não criar pastas vazias ou abstrações para módulos que ainda não existem.

Estrutura atual:

```text
teachflow/
├── src/
│   ├── app/                 # apresentação (rotas, layouts, route handlers, server actions)
│   │   ├── (auth)/
│   │   ├── (dashboard)/
│   │   ├── onboarding/
│   │   └── api/
│   ├── components/          # ui/ (primitivas), shared/ (produto), layout/
│   ├── lib/                 # auth/, database/, env, logger, errors, http, utilitários
│   ├── modules/
│   │   ├── organizations/   # schemas, repository, service
│   │   ├── catalog/         # modalidades, serviços e locais
│   │   ├── students/        # alunos e telefone E.164
│   │   ├── lessons/         # aulas, participantes, conflitos, disponibilidade, presença
│   │   ├── classes/         # turmas, horários, matrículas, geração de aulas
│   │   └── financial/       # cobranças, pagamentos, saldo e situação financeira
│   ├── generated/prisma/    # Prisma Client gerado (não versionado)
│   └── proxy.ts
├── prisma/                  # schema, migrations, seed
├── tests/                   # unit/, integration/, e2e/, support/
├── docs/
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

Modalidades, serviços e locais ficaram juntos em `catalog`; matrículas em `classes`; presença em `lessons`. Módulos previstos (criados apenas quando forem implementados): `waitlist`, `notifications`, `whatsapp`, `automation`. O worker, quando existir, terá seu ponto de entrada próprio (ex.: `src/worker/`) e importará os mesmos módulos.

### 4.4 Multi-tenancy

O sistema é multi-tenant desde o início. Estas regras já estão implementadas e testadas (Fase 1) e valem para todo domínio novo.

- `Organization` representa a organização/estrutura de trabalho do professor e é o limite de isolamento dos dados.
- `OrganizationMembership` representa o vínculo de um usuário com uma organização, com papel (`OrganizationRole`).
- O **contexto da organização é resolvido e validado no servidor** (`resolveOrganizationContext` / `requireOrganizationAccess`) a partir do `userId` da sessão. O resultado é um `OrganizationContext`.
- **Nunca confiar em `organizationId` enviado pelo frontend** (URL, query, corpo, cabeçalho) sem verificar a membership do usuário naquela organização.
- **Toda consulta e operação de negócio recebe o `OrganizationContext`** e filtra por `context.organization.id`. Repositories de dados de tenant não expõem funções sem esse filtro.
- IDs de outras entidades recebidos do cliente (aluno, turma, aula) são sempre buscados **com** o filtro de organização; um ID de outra organização se comporta como inexistente.
- Acesso negado responde **404**, não 403, para não revelar a existência de dados de outras organizações. Em páginas do painel com streaming (`loading.tsx`), o Next.js entrega a página 404 com HTTP 200 e `noindex`; nenhum dado é enviado (ver `DEVELOPMENT.md`).
- **Tarefas assíncronas** (jobs, webhooks, automações) carregam o `organizationId` resolvido no momento da criação e revalidam o vínculo dos dados ao processar. Um job nunca opera sobre mais de uma organização sem que isso seja explícito e testado.
- Logs, mensagens de erro e respostas de API não podem vazar dados de outra organização.
- **Cada domínio novo inclui testes de isolamento** entre duas organizações (consultas, mutations, APIs e, quando houver, jobs).

O modelo de autenticação e multi-tenancy existente não deve ser alterado sem uma necessidade técnica concreta, documentada e aprovada.

### 4.5 Domínios e modelo de dados

O modelo abaixo orienta as próximas fases. Não é um schema final: cada entidade será detalhada e revisada na fase em que for implementada.

| Entidade | Responsabilidade | Situação |
|---|---|---|
| User | Conta de acesso do professor | Implementada |
| Organization | Organização/conta do professor, com fuso horário | Implementada |
| OrganizationMembership | Vínculo usuário–organização, com papel | Implementada |
| Student | Aluno dentro da organização | Implementada |
| Modality | Modalidade oferecida pela organização (cadastro, não enum) | Implementada |
| Service | Serviço/atividade: modalidade, formato individual/coletivo, duração, capacidade e preço padrão | Implementada |
| Location | Local de atendimento | Implementada |
| Class | Turma: configuração recorrente de uma atividade coletiva | Implementada |
| ClassSchedule | Regras de recorrência da turma | Implementada |
| ClassEnrollment | Matrícula de aluno na turma | Implementada |
| Lesson | Ocorrência concreta de uma aula (de turma, individual ou avulsa) | Implementada |
| LessonParticipant | Vaga do aluno na aula e presença registrada (o "Attendance" previsto) | Implementada |
| WhatsAppConnection | Conexão do provedor com a organização | Prevista |
| WhatsAppPoll / WhatsAppPollOption | Histórico de enquetes e opções | Prevista |
| Notification | Mensagens enviadas ao aluno/professor e seu status | Prevista |
| WebhookEvent | Evento recebido e payload original | Prevista |
| BackgroundJob | Tarefas persistentes e tentativas | Prevista |
| Charge / Payment | Cobrança (mensalidade, pacote, avulsa) e pagamento manual | Implementada (Fases 2C.1 e 2C.2; saldo e status derivados) |
| ImportBatch / ImportKey | Lote de importação e chave de idempotência por organização | Implementada (Fase 2C.4) |

Diretrizes de modelagem:
- **Aulas individuais e coletivas usam o mesmo modelo.** Uma aula individual é uma `Lesson` com capacidade 1; uma `Lesson` pode existir sem `Class` (aula avulsa ou agendamento individual).
- **Nada de regras de modalidade no schema.** Evitar enums, colunas ou condições que façam o sistema funcionar como uma modalidade específica (ex.: "dupla", "areia", "raia"). Diferenças entre modalidades aparecem como configuração (capacidade, duração, local), não como código condicional.
- **Modalidades, serviços e locais são cadastros da organização**, não listas fixas no código. Sugestões iniciais, se houver, são dados criados de forma explícita.
- Dados operacionais possuem `organizationId` ou estão ligados a uma entidade que permita validar inequivocamente a organização.
- Índices para consultas por organização, turma, aula, aluno e competência.
- Chaves únicas para impedir matrículas, presenças, ocorrências e cobranças duplicadas.
- Telefones normalizados (E.164).
- Não usar exclusão física quando ela destruir histórico operacional importante. Preferir status ativo/inativo ou exclusão lógica.
- IDs UUID v7 e datas `timestamptz` (padrão já adotado).

### 4.6 Regras de negócio e integridade

O banco é a fonte da verdade. Toda operação valida permissões e organização antes de qualquer efeito.

- **Operações críticas usam transações:** confirmar presença, reservar vaga, inserir/promover na lista de espera, criar ocorrências de aula, gerar cobranças, registrar pagamentos, registrar envio de enquete.
- **Sem duplicidade de agendamentos:** restrições únicas no banco (ex.: aluno por aula, ocorrência por turma e horário) somadas a verificações no caso de uso. A restrição do banco é a garantia final.
- **Sem overbooking:** a reserva de vaga é protegida contra concorrência entre requisições e processos diferentes (lock da aula com `SELECT ... FOR UPDATE` ou equivalente dentro da transação). Nunca controlar capacidade só em memória ou só no cliente.
- **Lista de espera** respeita capacidade e disponibilidade; a promoção ocorre na mesma transação que libera a vaga, com ordem determinística.
- **Recorrência consistente:** a turma guarda a regra (dias, horário local, fuso, vigência); ocorrências são geradas de forma idempotente (chave única por turma + início). Alterar a regra afeta apenas ocorrências futuras não modificadas manualmente; exceções (cancelamento, remarcação) ficam registradas na ocorrência.
- **Datas e fuso horário:** instantes são armazenados em UTC (`timestamptz`); horários recorrentes são definidos em horário local + fuso IANA da organização (ou do local, quando explicitamente diferente). Conversões usam o fuso, nunca deslocamentos fixos, para suportar mudanças de horário de verão.
- **Valores monetários** em centavos (inteiro) com código da moeda quando necessário. Nunca `float`/`double`. Cálculos com inteiros; formatação só na apresentação.
- **Idempotência** em rotinas que podem ser repetidas (geração de aulas, cobranças, processamento de eventos).
- **Regras de negócio não ficam em componentes React.** Validações no cliente são apenas conveniência de UX.

### 4.7 Segurança

- Autenticação baseada em sessão persistida (Better Auth). Não implementar autenticação própria.
- Cookies seguros, HttpOnly e SameSite apropriado.
- Senhas armazenadas com algoritmo moderno de hash.
- Rate limit no login e endpoints sensíveis.
- Autorização no servidor em todas as operações.
- Isolamento multi-tenant em todas as consultas (seção 4.4).
- Segredos somente em variáveis de ambiente, nunca versionados.
- Validação de payloads externos.
- Verificação de assinatura/token do webhook conforme suporte do provedor.
- Não colocar segredo de webhook em query string.
- Logs sem senhas, tokens ou dados pessoais desnecessários.
- Política de CORS restritiva.
- Proteção contra CSRF conforme o mecanismo de autenticação.
- Auditoria das ações administrativas relevantes.

### 4.8 Processamento assíncrono e integrações

WhatsApp, notificações e IA exigirão processamento fora do ciclo da requisição. Nada disso existe ainda; quando for implementado:

- **Processamentos demorados não bloqueiam requisições HTTP.** A requisição registra a intenção (job/evento) e responde.
- **Webhooks são persistidos antes do processamento** (fluxo da seção 3.8).
- **Idempotência para eventos externos:** chave de deduplicação única por provedor + identificador do evento; reprocessar o mesmo evento não muda o resultado.
- **Retry com backoff, limite de tentativas e reprocessamento manual** de eventos e jobs com falha.
- **Fila persistida no PostgreSQL** (tabela de jobs com lease/lock, ex.: `FOR UPDATE SKIP LOCKED`). Redis não é obrigatório no MVP.
- **Nunca usar memória do processo** (`Map`, variáveis globais, timers) como armazenamento de tarefas, locks ou eventos pendentes.
- **Worker separado** do processo web quando houver processamento assíncrono real. Será outro serviço no Docker Compose, executando o mesmo código.
- **O worker compartilha regras de negócio pelos módulos** (`src/modules`), sem depender de `src/app`, React ou Next.js. Casos de uso devem ser chamáveis sem HTTP.
- **Jobs carregam o contexto da organização** e respeitam as regras da seção 4.4.
- **Efeitos externos após commit:** mensagens só são enviadas depois que a transação que as originou foi confirmada (ex.: job criado na mesma transação — padrão outbox).
- **IA e automações** usam os mesmos casos de uso e permissões que o professor; nunca acessam o banco por fora das regras de domínio.

### 4.9 Ambiente e infraestrutura

- Ambiente local reproduzível com Docker Compose: `app` (Next.js em desenvolvimento), `db` (PostgreSQL com volume persistente) e `db-test` (PostgreSQL efêmero para testes, perfil `test`). O `worker` é reservado e só será adicionado com a Fase 4.
- O banco de desenvolvimento nunca é resetado, truncado ou recriado por testes ou scripts. Testes usam exclusivamente um banco local cujo nome termina em `_test`.
- O PostgreSQL nunca é exposto fora de `127.0.0.1`. O acesso externo para testes com professores (Cloudflare Quick Tunnel) aponta apenas para a aplicação na porta 3200.
- Infraestrutura de produção (imagem otimizada, hospedagem, migrations em deploy) ainda não foi definida; ver `docs/DEVELOPMENT.md`.

Detalhes operacionais (comandos, variáveis, túnel) ficam em `README.md` e `docs/DEVELOPMENT.md`.

---

## 5. Experiência do usuário

### Identidade visual aprovada

A identidade visual do TeachFlow ("Modern Sports Performance") está **aprovada e congelada**: paleta, tipografia, design system, componentes, layouts, sidebar, dashboard, responsividade, ícones, espaçamentos e estilos. Mudanças de infraestrutura ou backend não alteram a interface. Redesign, modernização visual ou substituição de componentes só com pedido explícito.

### Mobile-first obrigatório

O professor provavelmente administrará o negócio pelo celular.

O produto deverá ser desenhado primeiro para telas móveis, não apenas adaptado depois.

Diretrizes:
- Navegação inferior no mobile.
- Sidebar no desktop.
- Ações principais acessíveis com uma mão.
- Cards compactos.
- Listas legíveis.
- Formulários curtos e objetivos.
- Feedback visual imediato.
- Estados vazios bem explicados.
- Sem scroll horizontal nas telas principais.
- Calendário e presença com boa usabilidade em telas pequenas.

### PWA

A arquitetura deverá permitir uma experiência instalável no futuro.

Não implementar notificações push, sincronização offline ou funcionalidades nativas no primeiro ciclo, salvo necessidade real identificada.

### Direção visual

Interface moderna, limpa e profissional, adequada a um SaaS de gestão esportiva.

Priorizar:
- Hierarquia visual clara.
- Tipografia legível.
- Espaçamento consistente.
- Componentes reutilizáveis.
- Estados de loading, erro e sucesso.
- Design responsivo.

Evitar um dashboard genérico cheio de gráficos sem utilidade operacional.

---

## 6. Requisitos não funcionais

- TypeScript strict.
- Código legível e modular.
- Regras de negócio testáveis sem depender da interface.
- Tratamento consistente de erros.
- Logs estruturados.
- Migrações versionadas.
- Seed de desenvolvimento seguro e não destrutivo.
- Ambiente local reproduzível com Docker.
- `.env.example` atualizado.
- Documentação de execução e configuração.
- Testes automatizados para regras críticas.
- Nenhum segredo versionado.

O comando de seed nunca poderá apagar automaticamente os dados existentes. A criação de dados de demonstração deverá ser explícita, idempotente e segura.

---

## 7. Estratégia de testes

### Unitários

Testar:
- Cálculo de vagas.
- Confirmação e recusa.
- Lista de espera.
- Promoção automática.
- Regras de elegibilidade do aluno.
- Duplicidade de eventos.
- Idempotência.
- Geração de cobranças.
- Geração de aulas recorrentes, incluindo fuso horário.

### Integração

Testar:
- Isolamento entre organizações (obrigatório em todo domínio novo).
- Transações de presença.
- Concorrência por vagas.
- Processamento de webhook.
- Retry de eventos.
- Reprocessamento.
- Envio de enquetes.
- Duplicidade de cobranças.

### End-to-end

Testar os fluxos principais:
- Cadastro e onboarding do professor.
- Cadastro de aluno.
- Criação de turma e de aula individual.
- Criação de aula.
- Envio de enquete.
- Resposta recebida e presença atualizada.
- Entrada e promoção na lista de espera.
- Registro de cobrança e pagamento.

Os testes de integração e E2E utilizam banco de testes isolado, com setup e teardown explícitos. Não executar testes que recriem ou limpem o banco de desenvolvimento.

---

## 8. Fases de implementação

### Fase 0 — Fundação técnica — concluída

- Criar projeto Next.js.
- Configurar TypeScript, Tailwind e componentes.
- Configurar PostgreSQL via Docker.
- Configurar Prisma.
- Configurar lint, formatação e testes.
- Criar documentação inicial.
- Criar estrutura modular.
- Configurar variáveis de ambiente.

**Critério de conclusão:** aplicação executa localmente, banco conecta, migração funciona e testes básicos passam.

### Fase 1 — Autenticação e multi-tenancy — concluída

- Cadastro e login.
- Sessão segura.
- Organização.
- Membership.
- Onboarding.
- Proteção das rotas.
- Isolamento dos dados.

**Critério de conclusão:** dois usuários de organizações diferentes não conseguem acessar dados um do outro.

### Fase 2 — Gestão de alunos e turmas

**Fase 2B (núcleo operacional) — concluída, aguardando revisão:** alunos, modalidades, serviços,
locais, turmas, matrículas, horários recorrentes, aulas individuais/coletivas/avulsas, agenda,
conflitos, presença registrada pelo professor e painel com dados reais (também cobre parte da
Fase 3). Ficaram fora: associação de grupo WhatsApp, lista de espera e confirmação prévia.

- CRUD de alunos.
- CRUD de turmas.
- Matrículas.
- Horários recorrentes.
- Associação de grupo WhatsApp.
- Validações e filtros.

Antes de iniciar: decidir em quais fases entram modalidades, serviços e locais (seção 3.3), já que turmas dependem de modalidade e local.

### Fase 3 — Aulas e presença

- Ocorrências de aulas (recorrentes, individuais e avulsas).
- Controle de capacidade.
- Presença.
- Lista de espera.
- Promoção automática.
- Ações manuais do professor.
- Histórico.

### Fase 4 — WhatsApp e automações

- Adaptador de provedor.
- Conexão com Evolution API.
- Envio de enquete.
- Recebimento de webhook.
- Persistência de eventos.
- Worker.
- Idempotência.
- Retry e reprocessamento.
- Agendamento automático.
- Histórico de enquetes.

### Fase 5 — Financeiro

**Fases 2C.1 a 2C.4 — implementadas, aguardando revisão:** cobranças, pagamentos manuais
parciais ou integrais, saldo derivado, situação, cancelamento, estorno, telas, indicadores,
resumo no painel e importação de planilhas. Sem gateway ou geração automática.

A importação fica em `/cadastros/importar`. O professor envia `.xlsx` ou `.csv`, confere o
mapeamento e a prévia e só então confirma. Cobranças e pagamentos exigem confirmação específica;
pagamento só entra se a planilha disser que foi recebido. Arquivos não ficam armazenados.

- Cobranças (mensalidade; pacotes e avulsas conforme decisão da fase).
- Pagamentos manuais.
- Pendências.
- Histórico.
- Indicadores.

### Fase 6 — Dashboard e experiência final

- Dashboard operacional.
- Refinamento mobile-first.
- PWA básica, se fizer sentido.
- Melhorias de acessibilidade e usabilidade.

### Fase 7 — Inteligência e expansão

Fora do MVP inicial:
- Agente de IA para atendimento.
- Comandos pelo WhatsApp.
- Relatórios avançados.
- Notificações inteligentes.
- App mobile com React Native/Expo.
- Planos e assinaturas do TeachFlow.
- Integrações de cobrança.

---

## 9. Fora do escopo inicial

Não desenvolver agora:
- Aplicativo nativo.
- Marketplace de professores.
- Área pública para alunos.
- Login de aluno.
- Agendamento público.
- Pagamento online.
- Integração PIX.
- Agente de IA.
- Microserviços.
- Infraestrutura Kubernetes.
- Sistema complexo de permissões.
- Relatórios financeiros avançados.
- Regras específicas por modalidade.

A arquitetura deve permitir evolução, mas não antecipar complexidade sem necessidade.

---

## 10. Critérios gerais de aceite

Uma funcionalidade só será considerada concluída quando:
1. O fluxo estiver implementado.
2. A validação estiver no servidor.
3. O isolamento por organização estiver garantido e testado.
4. Os estados de erro e sucesso estiverem tratados.
5. Os testes relevantes estiverem implementados e executados.
6. O comportamento estiver documentado quando necessário.
7. A interface funcionar em mobile e desktop, respeitando a identidade visual aprovada.
8. Não houver regressões conhecidas nas funcionalidades existentes.

---

## 11. Diretriz para desenvolvimento com IA

Claude/Cursor deverá atuar como agente de implementação, não como responsável por redefinir o produto.

Regras:
- Respeitar este documento.
- Não inventar funcionalidades.
- Não trocar a stack sem justificar e pedir aprovação.
- Não criar abstrações prematuras.
- Não implementar todas as fases de uma só vez.
- Não alterar a identidade visual aprovada.
- Trabalhar em etapas pequenas e verificáveis.
- Executar testes após cada etapa.
- Informar arquivos criados e alterados.
- Explicar decisões arquiteturais relevantes.
- Não afirmar que algo funciona sem executar a validação correspondente.
- Manter documentação atualizada.

**Este documento é a referência funcional e técnica do TeachFlow.**
