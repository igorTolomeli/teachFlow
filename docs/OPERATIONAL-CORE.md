# Núcleo operacional (Fase 2B)

Referência técnica de alunos, cadastros (modalidades, serviços e locais), turmas, aulas, agenda e
presença. As regras gerais continuam em [`ARCHITECTURE.md`](ARCHITECTURE.md) (seção 4) e o ambiente
em [`DEVELOPMENT.md`](DEVELOPMENT.md).

## Módulos

Cada módulo segue `schemas` (Zod) → `repository` (Prisma, sempre filtrando por organização) →
`service` (regras e transações). Páginas e server actions só chamam services.

| Módulo                 | Responsabilidade                                                | Depende de                                |
| ---------------------- | --------------------------------------------------------------- | ----------------------------------------- |
| `src/modules/catalog`  | Modalidades, serviços e locais                                  | organizations                             |
| `src/modules/students` | Alunos, telefone E.164, busca                                   | organizations                             |
| `src/modules/lessons`  | Aulas, participantes, conflitos, disponibilidade, presença      | organizations, catalog, students          |
| `src/modules/classes`  | Turmas, horários, matrículas, geração de aulas, desativar aluno | organizations, catalog, students, lessons |

A dependência é sempre em uma direção (`classes` → `lessons` → `students`/`catalog` →
`organizations`). Por isso a desativação de aluno, que precisa encerrar matrículas, fica em
`classes.service` (`deactivateStudent`).

Utilitários usados pelos módulos:

- `src/lib/local-time.ts`: datas locais `YYYY-MM-DD`, minutos do dia e conversão com fuso IANA
  (inclui horário de verão; horários inexistentes avançam, horários repetidos usam a primeira
  ocorrência).
- `src/lib/money.ts`: valores em centavos (inteiro) e conversão de/para texto em reais.
- `src/lib/text.ts`: normalização de nomes para unicidade (minúsculas, sem acentos, espaços únicos).
- `src/lib/database/locks.ts`: advisory locks transacionais do PostgreSQL.
- `src/modules/students/phone.ts`: normalização para E.164 (padrão Brasil, com 9º dígito em
  celulares antigos) e formatação.

## Entidades

| Tabela                | Papel                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `modalities`          | Modalidade da organização; nome normalizado único por organização                                |
| `services`            | Serviço: modalidade, formato (`INDIVIDUAL`/`GROUP`), duração, capacidade e preço em centavos     |
| `locations`           | Local; endereço opcional; `allows_concurrent_lessons` libera aulas simultâneas no mesmo local    |
| `students`            | Aluno; telefone E.164 único por organização; status ativo/inativo                                |
| `classes`             | Turma: serviço, modalidade, local, professor (membership), capacidade, duração, vigência, status |
| `class_schedules`     | Dia da semana + minuto local de início (um registro por horário)                                 |
| `class_enrollments`   | Matrícula; encerrar não apaga (status `ENDED`, data e motivo)                                    |
| `lessons`             | Aula concreta (de turma, individual ou coletiva avulsa), em `timestamptz`                        |
| `lesson_participants` | Vaga do aluno na aula (`BOOKED`/`CANCELED`) e presença (`PRESENT`/`ABSENT`/`EXCUSED`/nula)       |

Todas as tabelas têm `organization_id`. Status de dados com histórico nunca são apagados: alunos,
modalidades, serviços e locais são desativados; turmas são pausadas ou encerradas; matrículas e vagas
são encerradas/canceladas.

### Restrições no banco

- Únicas: telefone por organização; nomes normalizados por organização (serviço: por modalidade);
  horário por turma; aluno por aula; ocorrência por turma (`class_id`, `occurrence_starts_at`);
  matrícula ativa por aluno e turma (`active_flag` nulo nas encerradas permite várias históricas).
- `CHECK`: duração (5–1440 min), capacidade (1–500), serviço/aula individual com capacidade 1, preço
  ≥ 0, `ends_at > starts_at`, datas de término ≥ início, dia da semana e minuto válidos, coerência de
  `active_flag` com o status da matrícula.
- Índices para agenda por organização, professor, local e turma (`starts_at`) e por aluno.

## Regras principais

- **Organização:** todo service recebe o `OrganizationContext` do servidor. IDs de outra
  organização (aluno, turma, serviço, local, professor) se comportam como inexistentes
  (`NotFoundError` ou erro de validação do campo), nunca como acesso negado.
- **Aluno:** telefone obrigatório e normalizado; duplicado informa quem já usa o número. Desativar
  encerra as matrículas ativas e libera as vagas futuras, mantendo aulas passadas e presença.
- **Cadastros:** não é possível desativar modalidade com serviços ou turmas ativos; itens inativos não aparecem
  para novos agendamentos, mas continuam nas aulas e turmas existentes.
- **Serviço:** individual tem capacidade 1. Preço é inteiro em centavos (`price_cents`).
- **Turma:** só serviços coletivos; capacidade não pode ficar abaixo do número de matriculados;
  turma encerrada não reabre.
- **Aula individual = aula com capacidade 1.** Não há fluxo paralelo: aulas individuais e
  coletivas passam pelas mesmas regras de conflito e vaga.
- **Status da aula** (`SCHEDULED`, `COMPLETED`, `CANCELED`) é separado da **presença** de cada
  aluno. Cancelar mantém as vagas e o histórico; só aulas canceladas recebem reposição.

## Recorrência

- A turma guarda a regra (dias, horário local, duração, vigência) e o fuso é o da organização.
- `generateClassLessons` cria as ocorrências de hoje até `LESSON_GENERATION_HORIZON_DAYS` (padrão
  60, de 7 a 366) ou até o término da turma. Ocorrências passadas não são criadas.
- **Idempotência:** a chave única (`class_id`, `occurrence_starts_at`) e a consulta das chaves
  existentes impedem duplicatas; rodar de novo só cria o que falta. `classes.generated_until`
  registra até onde foi gerado.
- Os alunos matriculados entram em cada ocorrência gerada. Se um aluno já tem outra aula no
  horário, ele fica de fora daquela ocorrência e isso é informado (`studentsLeftOut`).
- Se o professor ou o local estão ocupados, a ocorrência não é criada e o motivo é informado
  (`skipped`).
- **Alterar a turma** remove apenas as ocorrências futuras geradas automaticamente, ainda agendadas,
  sem presença, sem reposições e não modificadas manualmente, e gera de novo com a regra nova.
  Ocorrências editadas, canceladas ou com participantes alterados à mão ficam marcadas
  `manually_modified` e são preservadas.
- **Pausar** remove as futuras não modificadas; **reativar** gera de novo; **encerrar** encerra as
  matrículas, cancela as vagas futuras e fixa a data de término.
- A geração roda ao criar/alterar/reativar a turma, ao matricular e no botão "Gerar próximas aulas".
  Ainda não há rotina automática diária (não existe worker nesta fase): turmas sem nenhuma ação por
  mais tempo que o horizonte precisam do botão. Ver pendências no relatório da fase.

## Conflitos e concorrência

Verificados no backend, dentro da transação, para criar, remarcar, reposição, gerar ocorrências,
matricular e adicionar/mover participantes:

| Conflito    | Regra                                                                   |
| ----------- | ----------------------------------------------------------------------- |
| Professor   | Não pode ter duas aulas agendadas que se sobreponham                    |
| Local       | Não pode ter duas aulas sobrepostas, salvo `allows_concurrent_lessons`  |
| Aluno       | Não pode estar agendado em duas aulas sobrepostas                       |
| Overbooking | Vagas `BOOKED` nunca passam da capacidade da aula; matrículas, da turma |

Sobreposição é `[início, fim)`: uma aula que termina às 19h não conflita com outra que começa às 19h.
Aulas canceladas não ocupam horário.

Proteção contra corrida entre requisições:

1. Advisory locks transacionais (`pg_advisory_xact_lock`) por recurso — `teacher:<id>`,
   `location:<id>` (exceto locais com aulas simultâneas) e `student:<id>` — adquiridos em ordem
   alfabética para reduzir deadlocks.
2. `SELECT ... FOR UPDATE` na aula ou na turma antes de contar vagas.
3. Revalidação dos conflitos já com os locks e restrições únicas como garantia final.

Se mesmo assim o PostgreSQL detectar um deadlock, ele aborta uma das transações e o usuário recebe
erro genérico para tentar de novo. Os testes de integração cobrem reservas simultâneas da última
vaga, matrículas simultâneas e agendamentos simultâneos do mesmo professor.

## Agenda

`/aulas` mostra as aulas por **dia**, **semana** (segunda a domingo) ou **mês** (grade de semanas
completas), com navegação anterior/próximo/hoje e filtros de modalidade, local e status. A URL guarda
o estado (`view`, `data`, `modalidade`, `local`, `status`). A consulta usa `listLessons`, que limita o
período a 62 dias e converte os dias locais para UTC com o fuso da organização. Turmas e o painel
usam `listUpcomingLessons`.

## Presença

- Estados: `PRESENT`, `ABSENT`, `EXCUSED` ou nulo (não registrado), por aluno e por aula
  (`lesson_participants`, único por aula + aluno).
- Só alunos com vaga `BOOKED` recebem presença; aulas canceladas e aulas que ainda não começaram
  não recebem. Registrar de novo atualiza o valor (sem duplicar linhas).
- Aluno com presença registrada não pode ser removido nem remarcado daquela aula.
- `getAttendanceSummary` calcula presentes, ausentes, justificados, não registrados e a taxa
  (`present / (present + absent + excused)`), por aluno ou turma e por período.
  `getClassAttendanceByStudent` dá o resumo de cada aluno de uma turma.
- Confirmação prévia por WhatsApp e lista de espera (ARCHITECTURE 3.6) são estados diferentes e
  ficam para as próximas fases.

## Telas

| Rota                         | Conteúdo                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------- |
| `/painel`                    | Próxima aula real (confirmados e vagas), aulas de hoje, totais, primeiros passos |
| `/cadastros`                 | Modalidades, serviços e locais (criar, editar, desativar/reativar)               |
| `/alunos`, `/alunos/novo`    | Lista com busca por nome/telefone e filtro de status; cadastro                   |
| `/alunos/[id]`, `.../editar` | Dados, frequência (90 dias), turmas, próximas aulas, histórico; desativar        |
| `/turmas`, `/turmas/nova`    | Lista por status com vagas; criação com dias e horários                          |
| `/turmas/[id]`, `.../editar` | Matricular/encerrar matrícula, vagas, frequência, próximas e anteriores          |
| `/aulas`, `/aulas/nova`      | Agenda dia/semana/mês com filtros; aula individual ou coletiva avulsa            |
| `/aulas/[id]`, `.../editar`  | Detalhes, participantes, presença, cancelar, reposição, remarcar, concluir       |

Server actions ficam em `actions.ts` de cada rota e usam `runAction`
(`src/app/(dashboard)/_lib/run-action.ts`), que resolve a organização pela sessão, chama o service
e traduz erros de domínio em mensagens do formulário. Itens fora da fase continuam "Em breve"
(lista de espera, WhatsApp). As telas e o núcleo de cobranças estão em
[`FINANCIAL-CORE.md`](FINANCIAL-CORE.md). A página do aluno inclui a seção financeira.

## Services para consumidores futuros (IA / WhatsApp)

Funções tipadas, independentes de React e de HTTP. Todas recebem um `OrganizationContext` já
resolvido no servidor (no futuro, pelo número de WhatsApp conectado à organização) e validam a
entrada com Zod. Erros são `DomainError` com `code` estável (`NOT_FOUND`, `VALIDATION_ERROR`,
`LESSON_FULL`, `TEACHER_CONFLICT`, `LOCATION_CONFLICT`, `STUDENT_CONFLICT`, `ALREADY_BOOKED`,
`CLASS_FULL`, `LESSON_NOT_SCHEDULED`…).

| Necessidade                     | Função                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Identificar aluno pelo telefone | `students.findStudentByPhone(ctx, phone)` (aceita qualquer formato)                                  |
| Dados do aluno                  | `students.getStudent(ctx, id)`                                                                       |
| Modalidades e serviços          | `catalog.listModalities(ctx, { status })`, `catalog.listServices(ctx, { status, modalityId })`       |
| Turmas e vagas                  | `classes.listClasses(ctx, { status })` (`enrolled`, `spotsLeft`), `classes.getClass`                 |
| Vagas em aulas                  | `lessons.findOpenSpots(ctx, { days, modalityId, serviceId })`                                        |
| Disponibilidade do professor    | `lessons.checkAvailability(ctx, {...})`, `lessons.findFreeSlots(ctx, {...})`                         |
| Aulas do aluno                  | `lessons.listUpcomingLessons(ctx, { studentId })`, `lessons.listStudentLessons(ctx, id, { before })` |
| Criar agendamento               | `lessons.createLesson(ctx, {...})` ou `lessons.addLessonParticipant(ctx, lessonId, studentId)`       |
| Cancelar agendamento            | `lessons.cancelStudentBooking(ctx, { lessonId, studentId, reason })`                                 |
| Remarcar                        | `lessons.moveLessonParticipant(ctx, {...})` (outra aula) ou `lessons.updateLesson` (aula individual) |
| Presença                        | `lessons/attendance.recordAttendance`, `getAttendanceSummary`                                        |

`findFreeSlots` recebe a janela do dia (`dayStart`/`dayEnd`) porque ainda não existe cadastro de
expediente do professor. Os services não enviam mensagens nem decidem por conta própria: o
consumidor (IA) interpreta a conversa e chama a função; as regras de vaga e conflito são as mesmas
das telas.

## Migrations

- `20261217222324_operational_core`: cria enums, as nove tabelas acima, índices, chaves únicas e as
  restrições `CHECK` (escritas à mão no fim do arquivo; o Prisma não as gerencia e não as remove).
  Nenhuma tabela existente é alterada ou apagada.
- Aplicada no banco de desenvolvimento com `pnpm db:migrate`; o banco de testes recebe as migrations
  no setup dos testes.

## Testes

| Arquivo                                           | Cobre                                                                                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/local-time.test.ts`                   | Datas locais, fusos do Brasil, horário de verão (horas puladas/repetidas)                                              |
| `tests/unit/phone-money-text.test.ts`             | E.164, rejeições, centavos, normalização de nomes                                                                      |
| `tests/unit/operational-schemas.test.ts`          | Schemas de serviço, aluno, turma e aula                                                                                |
| `tests/integration/catalog-students.test.ts`      | Cadastros, unicidade, desativação, busca de alunos                                                                     |
| `tests/integration/lessons.test.ts`               | Aulas, conflitos, capacidade, cancelamento, reposição, presença, concorrência                                          |
| `tests/integration/classes.test.ts`               | Geração idempotente, conflitos na geração, matrícula concorrente, ressincronização, status, desativação                |
| `tests/integration/operational-isolation.test.ts` | Isolamento A/B em consultas e mutations                                                                                |
| `tests/e2e/operational.spec.ts`                   | Fluxo cadastros → aluno → turma → matrícula → agenda → cancelamento/reposição → presença; telas sem rolagem horizontal |
| `tests/e2e/operational-isolation.spec.ts`         | Páginas de outra organização mostram 404 sem vazar dados; rotas exigem login                                           |

As páginas do painel ficam dentro do `loading.tsx` de `(dashboard)`: quando `notFound()` é chamado,
o Next.js já começou o streaming e responde HTTP 200 com a página 404 e `noindex` ("soft 404"). Os
dados nunca são enviados; os testes E2E verificam isso. Um 404 de status real exige mudar o
boundary de loading ou checar no `proxy` (decisão pendente).
