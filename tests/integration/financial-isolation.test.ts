import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { createClass } from "@/modules/classes/class.service";
import {
  calculatePendingBalance,
  cancelCharge,
  createCharge,
  determineChargeStatus,
  getCharge,
  getChargeComposition,
  getFinancialOverview,
  getMonthlyReceipts,
  getPayment,
  getStudentFinancialSummary,
  listChargesByPeriod,
  listChargesByStudent,
  listPayments,
  recordPayment,
  voidPayment,
} from "@/modules/financial/financial.service";
import { createLesson } from "@/modules/lessons/lesson.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import { addStudent, createCatalog, createTenant, expectDomainError, localDay } from "./fixtures";

describe("financial isolation between organizations", () => {
  let orgA: OrganizationContext;
  let orgB: OrganizationContext;
  let chargeId: string;
  let paymentId: string;
  let studentA: string;
  let catalogA: Awaited<ReturnType<typeof createCatalog>>;

  beforeEach(async () => {
    orgA = await createTenant("Financeiro A");
    orgB = await createTenant("Financeiro B");
    catalogA = await createCatalog(orgA);
    studentA = (await addStudent(orgA, "Aluno A")).id;
    const charge = await createCharge(orgA, {
      studentId: studentA,
      description: "Mensalidade A",
      amount: "150,00",
      dueDate: localDay(orgA, 3),
      serviceId: catalogA.individual.id,
    });
    const paid = await recordPayment(orgA, charge.id, {
      amount: "50,00",
      paidOn: localDay(orgA, 0),
      method: "PIX",
    });
    chargeId = charge.id;
    paymentId = paid.payments[0].id;
  });

  it("hides charges and payments of another organization", async () => {
    await expectDomainError(getCharge(orgB, chargeId), "NOT_FOUND");
    await expectDomainError(getPayment(orgB, paymentId), "NOT_FOUND");
    await expectDomainError(listPayments(orgB, chargeId), "NOT_FOUND");
    await expectDomainError(calculatePendingBalance(orgB, chargeId), "NOT_FOUND");
    await expectDomainError(determineChargeStatus(orgB, chargeId), "NOT_FOUND");
    await expectDomainError(listChargesByStudent(orgB, studentA), "NOT_FOUND");
    await expectDomainError(getStudentFinancialSummary(orgB, studentA), "NOT_FOUND");
    await expectDomainError(getCharge(orgB, randomUUID()), "NOT_FOUND");
    await expectDomainError(getCharge(orgB, "nao-e-um-id"), "NOT_FOUND");

    const listed = await listChargesByPeriod(orgB, {
      from: localDay(orgB, -1),
      to: localDay(orgB, 10),
    });
    expect(listed.charges).toEqual([]);

    const overview = await getFinancialOverview(orgB, { preset: "mes" });
    expect(overview).toMatchObject({
      receivedCents: 0,
      openCents: 0,
      overdueCents: 0,
      chargedCents: 0,
    });
    expect((await getMonthlyReceipts(orgB)).every((month) => month.receivedCents === 0)).toBe(true);
    const composition = await getChargeComposition(orgB, {
      from: localDay(orgB, -1),
      to: localDay(orgB, 10),
    });
    expect(composition).toMatchObject({ receivedCents: 0, remainingCents: 0, chargeCount: 0 });
  });

  it("rejects mutations against another organization's charge or payment", async () => {
    await expectDomainError(
      recordPayment(orgB, chargeId, {
        amount: "10,00",
        paidOn: localDay(orgB, 0),
        method: "CASH",
      }),
      "NOT_FOUND",
    );
    await expectDomainError(cancelCharge(orgB, chargeId, { reason: "invasao" }), "NOT_FOUND");
    await expectDomainError(voidPayment(orgB, paymentId, { reason: "invasao" }), "NOT_FOUND");
    await expectDomainError(
      voidPayment({ ...orgA, membershipId: orgB.membershipId }, paymentId, {
        reason: "membership cruzada",
      }),
      "NOT_FOUND",
    );

    const stillA = await getCharge(orgA, chargeId);
    expect(stillA).toMatchObject({
      paidCents: 5_000,
      remainingCents: 10_000,
      status: "PARTIALLY_PAID",
    });
  });

  it("rejects creating a charge with a student or catalog id from another organization", async () => {
    const catalogB = await createCatalog(orgB);
    const studentB = await addStudent(orgB, "Aluno B");

    await expectDomainError(
      createCharge(orgB, {
        studentId: studentA,
        description: "Cruzada",
        amount: "80,00",
        dueDate: localDay(orgB, 2),
      }),
      "NOT_FOUND",
    );
    await expectDomainError(
      createCharge(orgB, {
        studentId: studentB.id,
        description: "Serviço de A",
        amount: "80,00",
        dueDate: localDay(orgB, 2),
        serviceId: (await getCharge(orgA, chargeId)).serviceId,
      }),
      "NOT_FOUND",
    );

    const own = await createCharge(orgB, {
      studentId: studentB.id,
      description: "Mensalidade B",
      amount: "80,00",
      dueDate: localDay(orgB, 2),
      serviceId: catalogB.individual.id,
    });
    expect(own.studentId).toBe(studentB.id);
  });

  it("rejects creating a charge with a class or lesson id from another organization", async () => {
    const { classId } = await createClass(orgA, {
      name: "Turma A",
      serviceId: catalogA.group.id,
      locationId: catalogA.location.id,
      teacherMembershipId: orgA.membershipId,
      capacity: 4,
      durationMinutes: 60,
      startDate: localDay(orgA, 1),
      schedules: [{ weekday: 2, startTime: "18:00" }],
    });
    const lesson = await createLesson(orgA, {
      serviceId: catalogA.individual.id,
      locationId: catalogA.location.id,
      teacherMembershipId: orgA.membershipId,
      date: localDay(orgA, 1),
      startTime: "08:00",
      studentIds: [studentA],
    });
    const catalogB = await createCatalog(orgB);
    const studentB = await addStudent(orgB, "Aluno B");

    await expectDomainError(
      createCharge(orgB, {
        studentId: studentB.id,
        description: "Turma de A",
        amount: "80,00",
        dueDate: localDay(orgB, 2),
        classId,
      }),
      "NOT_FOUND",
    );
    await expectDomainError(
      createCharge(orgB, {
        studentId: studentB.id,
        description: "Aula de A",
        amount: "80,00",
        dueDate: localDay(orgB, 2),
        lessonId: lesson.id,
      }),
      "NOT_FOUND",
    );

    const own = await createCharge(orgB, {
      studentId: studentB.id,
      description: "Com serviço próprio",
      amount: "80,00",
      dueDate: localDay(orgB, 2),
      serviceId: catalogB.individual.id,
    });
    expect(own.classId).toBeNull();
    expect(own.lessonId).toBeNull();
  });
});
