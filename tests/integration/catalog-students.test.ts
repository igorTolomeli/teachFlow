import { beforeEach, describe, expect, it } from "vitest";

import {
  createModality,
  createService,
  listModalities,
  setModalityStatus,
  setServiceStatus,
  updateModality,
  updateService,
} from "@/modules/catalog/catalog.service";
import { createClass, deactivateStudent } from "@/modules/classes/class.service";
import { createLesson } from "@/modules/lessons/lesson.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";
import {
  createStudent,
  findStudentByPhone,
  getStudent,
  listStudents,
  updateStudent,
} from "@/modules/students/student.service";

import { createCatalog, createTenant, expectDomainError, localDay } from "./fixtures";

describe("catalog: modalities, services and locations", () => {
  let context: OrganizationContext;

  beforeEach(async () => {
    context = await createTenant("Arena Catálogo");
  });

  it("creates modalities and blocks names that only differ by case or accents", async () => {
    await createModality(context, { name: "Beach Tennis" });
    const futevolei = await createModality(context, { name: "Futevôlei" });
    expect(futevolei).toMatchObject({ name: "Futevôlei", status: "ACTIVE" });

    const duplicate = await expectDomainError(
      createModality(context, { name: "  FUTEVOLEI " }),
      "VALIDATION_ERROR",
    );
    expect(duplicate.message).toContain("Já existe");
    await expectDomainError(
      updateModality(context, futevolei.id, { name: "beach tennis" }),
      "VALIDATION_ERROR",
    );
    expect((await listModalities(context)).map((item) => item.name)).toEqual([
      "Beach Tennis",
      "Futevôlei",
    ]);
  });

  it("creates services tied to an active modality of the same organization", async () => {
    const { modality, group, individual } = await createCatalog(context);
    expect(group).toMatchObject({ format: "GROUP", capacity: 4, priceCents: 8000 });
    expect(individual).toMatchObject({ format: "INDIVIDUAL", capacity: 1, priceCents: 15000 });
    expect(group.modalityId).toBe(modality.id);

    const other = await createTenant("Outra Arena");
    const foreignModality = await createModality(other, { name: "Tênis" });
    await expectDomainError(
      createService(context, {
        modalityId: foreignModality.id,
        name: "Aula",
        format: "INDIVIDUAL",
        durationMinutes: 60,
        price: "100",
      }),
      "VALIDATION_ERROR",
    );
  });

  it("keeps the history consistent: in-use records cannot change identity or be deactivated", async () => {
    const { modality, group, location } = await createCatalog(context);
    await createClass(context, {
      name: "Turma A",
      serviceId: group.id,
      locationId: location.id,
      teacherMembershipId: context.membershipId,
      capacity: 4,
      durationMinutes: 60,
      startDate: localDay(context, 1),
      schedules: [{ weekday: 1, startTime: "18:00" }],
    });

    await expectDomainError(
      updateService(context, group.id, {
        modalityId: modality.id,
        name: group.name,
        format: "INDIVIDUAL",
        durationMinutes: 60,
        price: "80",
      }),
      "SERVICE_IN_USE",
    );
    await expectDomainError(setServiceStatus(context, group.id, "INACTIVE"), "SERVICE_IN_USE");
    await expectDomainError(setModalityStatus(context, modality.id, "INACTIVE"), "MODALITY_IN_USE");

    const updated = await updateService(context, group.id, {
      modalityId: modality.id,
      name: group.name,
      format: "GROUP",
      durationMinutes: 90,
      capacity: 6,
      price: "95,50",
    });
    expect(updated).toMatchObject({ durationMinutes: 90, capacity: 6, priceCents: 9550 });
  });

  it("does not offer inactive services for new lessons", async () => {
    const { individual, location } = await createCatalog(context);
    await setServiceStatus(context, individual.id, "INACTIVE");
    const student = await createStudent(context, { name: "Ana", phone: "21 99999-0001" });
    await expectDomainError(
      createLesson(context, {
        serviceId: individual.id,
        locationId: location.id,
        teacherMembershipId: context.membershipId,
        date: localDay(context, 1),
        startTime: "08:00",
        studentIds: [student.id],
      }),
      "VALIDATION_ERROR",
    );
  });
});

describe("students", () => {
  let context: OrganizationContext;

  beforeEach(async () => {
    context = await createTenant("Arena Alunos");
  });

  it("creates, edits and finds a student by phone in any format", async () => {
    const student = await createStudent(context, {
      name: "Bruno Lima",
      phone: "(21) 98765-4321",
      email: "Bruno@Example.com",
      birthDate: "1995-04-10",
    });
    expect(student).toMatchObject({
      phone: "+5521987654321",
      email: "bruno@example.com",
      birthDate: "1995-04-10",
      status: "ACTIVE",
    });

    const updated = await updateStudent(context, student.id, {
      name: "Bruno Lima Souza",
      phone: "+55 21 98765-4321",
      notes: "Prefere manhã",
    });
    expect(updated).toMatchObject({
      name: "Bruno Lima Souza",
      notes: "Prefere manhã",
      email: null,
    });

    expect((await findStudentByPhone(context, "5521987654321"))?.id).toBe(student.id);
    expect((await findStudentByPhone(context, "21 8765-4321"))?.id).toBe(student.id);
    expect(await findStudentByPhone(context, "21 91111-2222")).toBeNull();
    expect(await findStudentByPhone(context, "não é telefone")).toBeNull();
  });

  it("blocks the same phone for two students, including inactive ones", async () => {
    const first = await createStudent(context, { name: "Carla", phone: "21 97777-0000" });
    const duplicate = await expectDomainError(
      createStudent(context, { name: "Outra Carla", phone: "+55 (21) 97777-0000" }),
      "VALIDATION_ERROR",
    );
    expect(duplicate.message).toContain("Carla");

    const second = await createStudent(context, { name: "Davi", phone: "21 96666-0000" });
    await expectDomainError(
      updateStudent(context, second.id, { name: "Davi", phone: "21 97777-0000" }),
      "VALIDATION_ERROR",
    );

    await deactivateStudent(context, first.id);
    const inactiveDuplicate = await expectDomainError(
      createStudent(context, { name: "Carla Nova", phone: "21 97777-0000" }),
      "VALIDATION_ERROR",
    );
    expect(inactiveDuplicate.message).toContain("inativo");
  });

  it("allows the same phone in different organizations", async () => {
    const other = await createTenant("Outra Arena");
    await createStudent(context, { name: "Eva", phone: "21 95555-0000" });
    const elsewhere = await createStudent(other, { name: "Eva", phone: "21 95555-0000" });
    expect((await findStudentByPhone(other, "21 95555-0000"))?.id).toBe(elsewhere.id);
  });

  it("searches by name or phone and filters by status", async () => {
    const ana = await createStudent(context, { name: "Ana Paula", phone: "21 94444-1234" });
    await createStudent(context, { name: "Bianca", phone: "21 93333-5678" });
    const gone = await createStudent(context, { name: "Ana Inativa", phone: "21 92222-9999" });
    await deactivateStudent(context, gone.id);

    const byName = await listStudents(context, { query: "ana" });
    expect(byName.students.map((student) => student.id)).toEqual([ana.id]);
    const byPhone = await listStudents(context, { query: "5678" });
    expect(byPhone.students.map((student) => student.name)).toEqual(["Bianca"]);
    const inactive = await listStudents(context, { status: "INACTIVE" });
    expect(inactive.students.map((student) => student.id)).toEqual([gone.id]);
    expect((await listStudents(context, { status: "ALL" })).students).toHaveLength(3);
  });

  it("deactivates without deleting the student", async () => {
    const student = await createStudent(context, { name: "Felipe", phone: "21 91234-5678" });
    await deactivateStudent(context, student.id);
    const stored = await getStudent(context, student.id);
    expect(stored.status).toBe("INACTIVE");
    expect(stored.deactivatedAt).toBeInstanceOf(Date);
  });
});
