# Núcleo financeiro (Fases 2C.1 e 2C.2)

Referência técnica de cobranças e pagamentos manuais. As regras gerais continuam em
[`ARCHITECTURE.md`](ARCHITECTURE.md) (seção 4) e o ambiente em [`DEVELOPMENT.md`](DEVELOPMENT.md).
O núcleo operacional (alunos, serviços, turmas e aulas) está em
[`OPERATIONAL-CORE.md`](OPERATIONAL-CORE.md).

A Fase 2C.1 entrega modelagem, persistência e regras de negócio. A Fase 2C.2 entrega as telas
para o professor usar essas regras. A Fase 2C.3 entrega indicadores, gráficos e o resumo do
painel. A Fase 2C.4 importa cobranças e pagamentos de planilha: o pagamento só é registrado se a
coluna de confirmação estiver explícita e o professor aceitar a importação financeira. Valor
contratado não é tratado como dinheiro recebido. Geração automática de mensalidades e gateway
ficam para as próximas etapas.

## Módulo

`src/modules/financial` segue o mesmo padrão dos demais: `schemas` (Zod) → `repository` (Prisma,
sempre filtrando por organização) → `service` (regras e transações). Depende de `organizations`,
`students`, `catalog`, `classes` e `lessons` apenas pelos services públicos, para validar
referências opcionais.

O saldo e a situação da cobrança **não são gravados**. São derivados por uma única regra em
`financial-state.ts` a partir do valor total, dos pagamentos confirmados e da data de vencimento
no fuso da organização.

## Entidades

| Tabela     | Papel                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `charges`  | Cobrança do aluno: descrição, valor em centavos, vencimento (`date` local), observações e refs |
| `payments` | Pagamento da cobrança: valor em centavos, instante, forma, observações e status                |

Referências opcionais da cobrança: `service_id`, `class_id`, `lesson_id`. Todas precisam pertencer
à mesma organização; um id de outra organização se comporta como inexistente.

Formas de pagamento: `CASH` (dinheiro), `PIX`, `TRANSFER` (transferência), `CARD` (cartão),
`OTHER` (outro).

### Restrições no banco

- `CHECK`: `amount_cents > 0` em cobranças e pagamentos; cobrança cancelada exige `canceled_at`;
  pagamento `CONFIRMED` sem dados de estorno; pagamento `VOIDED` com `voided_at` e
  `voided_by_membership_id`.
- Índices por organização + aluno e organização + vencimento; pagamentos por cobrança.
- Pagamentos confirmados nunca são apagados. O estorno marca `VOIDED`, com data, motivo e
  `voided_by_membership_id` da membership autenticada. Não há estorno automático pelo sistema.
- Memberships não são desativadas neste momento. A FK do responsável usa `ON DELETE RESTRICT`:
  a membership que estornou não pode ser apagada, e o histórico financeiro permanece.

## Regras financeiras

A função `resolveChargeState` é a única regra de situação:

1. `CANCELED` se a cobrança foi cancelada.
2. `PAID` se o saldo restante é zero.
3. `OVERDUE` se ainda há saldo e a data local de hoje é **posterior** ao vencimento.
4. `PARTIALLY_PAID` se há pagamento confirmado e ainda há saldo, no vencimento ou antes.
5. `PENDING` nos demais casos.

O dia do vencimento ainda não é atraso. Pagamentos estornados não entram no saldo.

- Valor da cobrança e do pagamento em centavos inteiros (`Int`), nunca `float`/`Decimal` nesta
  base (decisão já adotada na Fase 2B; ver `DEVELOPMENT.md`).
- Pagamento parcial e vários pagamentos são permitidos.
- Pagamento acima do saldo restante é recusado (`PAYMENT_EXCEEDS_BALANCE`).
- Não há justificativa de negócio para overpay nesta fase.
- Cobrança cancelada não recebe pagamento.
- Cobrança paga não pode ser cancelada: estorne os pagamentos antes.
- Cancelar cobrança pendente, parcial ou vencida preserva o histórico de pagamentos.
- Data de pagamento não pode ser futura no fuso da organização. No dia corrente grava o instante
  atual; em dia anterior, o início desse dia local.

## Concorrência

`recordPayment`, `voidPayment` e `cancelCharge` abrem transação e fazem `SELECT … FOR UPDATE` na
cobrança. Dois pagamentos simultâneos não ultrapassam o total: o segundo relê o saldo já
atualizado.

## Services para consumidores futuros (IA / WhatsApp / telas)

Todas recebem um `OrganizationContext` resolvido no servidor e validam a entrada com Zod.

| Necessidade           | Função                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------- |
| Criar cobrança        | `financial.createCharge(ctx, {...})`                                                      |
| Consultar cobrança    | `financial.getCharge(ctx, id)`                                                            |
| Cobranças do aluno    | `financial.listChargesByStudent(ctx, studentId)`                                          |
| Cobranças por período | `financial.listChargesByPeriod(ctx, { from, to, status?, query?, dueDate?, studentId? })` |
| Resumo do aluno       | `financial.getStudentFinancialSummary(ctx, studentId)`                                    |
| Registrar pagamento   | `financial.recordPayment(ctx, chargeId, {...})`                                           |
| Consultar pagamentos  | `financial.listPayments(ctx, chargeId)`, `getPayment`                                     |
| Saldo pendente        | `financial.calculatePendingBalance(ctx, chargeId)`                                        |
| Situação financeira   | `financial.determineChargeStatus(ctx, chargeId)`                                          |
| Cancelar cobrança     | `financial.cancelCharge(ctx, chargeId, { reason })`                                       |
| Estornar pagamento    | `financial.voidPayment(ctx, paymentId, { reason })`                                       |
| Indicadores           | `financial.getFinancialOverview(ctx, { preset })`                                         |
| Recebimentos mensais  | `financial.getMonthlyReceipts(ctx)`                                                       |
| Composição do período | `financial.getChargeComposition(ctx, { from, to })`                                       |

## Migrations

- `20261218125624_financial_core`: enums `payment_method` e `payment_status`, tabelas `charges` e
  `payments`, índices, FKs e `CHECK` escritos à mão. Nenhuma tabela existente é apagada.
- `20261218130805_payment_void_actor`: `payments.voided_by_membership_id` com FK `RESTRICT` para
  `organization_memberships` e `CHECK` atualizado.

## Testes

| Arquivo                                         | Cobre                                                                                                                                     |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/financial-state.test.ts`            | Situação, saldo, vencimento, schemas de cobrança e pagamento                                                                              |
| `tests/integration/financial.test.ts`           | Criação, pagamento integral/parcial/múltiplo, excesso, atraso no fuso da organização, cancelamento, estorno com responsável, concorrência |
| `tests/integration/financial-isolation.test.ts` | Isolamento A/B em consultas, mutations, referências de aluno/serviço/turma/aula e membership do estorno                                   |
| `tests/e2e/financial.spec.ts`                   | Listagem, criação, filtros, detalhes, pagamento, saldo, cancelamento, estorno, indicadores e painel                                       |
| `tests/integration/financial-overview.test.ts`  | Recebimentos, saldo, vencido, composição, meses vazios, limites de período e fuso                                                         |

## Telas (Fase 2C.2)

| Rota               | Conteúdo                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `/financeiro`      | Indicadores, gráficos, lista com aluno, valores, vencimento, status e criação; filtros da lista e do período dos indicadores |
| `/financeiro/nova` | Criação de cobrança com referências opcionais a serviço, turma ou aula                                                       |
| `/financeiro/[id]` | Detalhe, histórico de pagamentos, registro de pagamento, cancelamento e estorno                                              |
| `/alunos/[id]`     | Seção financeira: totais, cobranças em aberto, vencidas e histórico de pagamentos                                            |

As páginas chamam os services financeiros. Saldo, status e totais não são recalculados no React.
Valores aparecem em reais; o servidor converte para centavos. No celular, o Financeiro é
acessado pela página Conta, no mesmo padrão de Cadastros.

## Indicadores (Fase 2C.3)

`getFinancialOverview` agrega no banco:

- recebido no período: pagamentos `CONFIRMED` com `paid_at` no intervalo local;
- em aberto: soma dos saldos atuais de todas as cobranças não canceladas;
- vencido: parte desse saldo com vencimento anterior a hoje no fuso da organização;
- cobrado no período: soma dos valores originais das cobranças criadas no intervalo, sem canceladas.

O vencido não se soma ao em aberto. `getMonthlyReceipts` agrupa os últimos 12 meses pelo mês local
do pagamento e preenche meses sem recebimento com zero. `getChargeComposition` usa as cobranças
criadas no período selecionado e os pagamentos confirmados vinculados a elas. Gráficos usam Recharts
3.11.3.
