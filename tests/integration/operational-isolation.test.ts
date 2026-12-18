import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/database/prisma";
import {
  getLocation,
  getModality,
  getService,
  listModalities,
  setServiceStatus,
  updateLocation,
} from "@/modules/catalog/catalog.service";
import {
  createClass,
  deactivateStudent,
  endEnrollment,
  enrollStudent,
  generateClassLessons,
  getClass,
  listClassEnrollments,
  listClasses,
  setClassStatus,
  updateClass,
} from "@/modules/classes/class.service";
import { getAttendanceSummary, recordAttendance } from "@/modules/lessons/attendance.service";
import { checkAvailability } from "@/modules/lessons/availability.service";
import {
  addLessonParticipant,
  cancelLesson,
  createLesson,
  getLesson,
  listLessons,
  listStudentLessons,
  scheduleMakeupLesson,
  updateLesson,
} from "@/modules/lessons/lesson.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";
import {
  findStudentByPhone,
  getStudent,
  listStudents,
  updateStudent,
} from "@/modules/students/student.service";

import { addStudent, createCatalog, createTenant, expectDomainError, localDay } from "./fixtures";

type Catalog = Awaited<ReturnType<typeof createCatalog>>;

async function seedTenant(name: string) {
  const context = await createTenant(name);
  const catalog = await createCatalog(context);
  const student = await addStudent(context, `Aluno ${name}`);
  const { classId } = await createClass(context, {
    name: `Turma ${name}`,
    serviceId: catalog.group.id,
    locationId: catalog.location.id,
    teacherMembershipId: context.membershipId,
    capacity: 4,
    durationMinutes: 60,
    startDate: localDay(context, 1),
    endDate: localDay(context, 14),
    schedules: [{ weekday: 2, startTime: "18:00" }],
  });
  const { enrollmentId } = await enrollStudent(context, classId, student.id);
  const lesson = await createLesson(context, {
    serviceId: catalog.group.id,
    locationId: catalog.location.id,
    teacherMembershipId: context.membershipId,
    date: localDay(context, -1),
    startTime: "08:00",
    studentIds: [student.id],
  });
  return { context, catalog, student, classId, enrollmentId, lesson };
}

describe("operational core isolation between organizations", () => {
  let alpha: Awaited<ReturnType<typeof seedTenant>>;
  let beta: Awaited<ReturnType<typeof seedTenant>>;
  let a: OrganizationContext;
  let betaCatalog: Catalog;

  beforeEach(async () => {
    alpha = await seedTenant("Alpha");
    beta = await seedTenant("Beta");
    a = alpha.context;
    betaCatalog = beta.catalog;
  });

  it("lists only the caller's own records", async () => {
    expect((await listStudents(a, { status: "ALL" })).students.map((item) => item.id)).toEqual([
      alpha.student.id,
    ]);
    expect((await listModalities(a)).map((item) => item.id)).toEqual([alpha.catalog.modality.id]);
    expect((await listClasses(a)).map((item) => item.id)).toEqual([alpha.classId]);
    const agenda = await listLessons(a, { from: localDay(a, -7), to: localDay(a, 30) });
    expect(agenda.length).toBeGreaterThan(0);
    expect(
      agenda.every((lesson) => lesson.classId === alpha.classId || lesson.id === alpha.lesson.id),
    ).toBe(true);
  });

  it("answers not found for another organization's students", async () => {
    await expectDomainError(getStudent(a, beta.student.id), "NOT_FOUND");
    await expectDomainError(
      updateStudent(a, beta.student.id, { name: "Invasor", phone: "21 90000-0000" }),
      "NOT_FOUND",
    );
    await expectDomainError(deactivateStudent(a, beta.student.id), "NOT_FOUND");
    expect(await findStudentByPhone(a, beta.student.phone)).toBeNull();
    expect(await listStudentLessons(a, beta.student.id)).toEqual([]);
    expect((await getAttendanceSummary(a, { studentId: beta.student.id })).total).toBe(0);
    expect((await getStudent(beta.context, beta.student.id)).status).toBe("ACTIVE");
  });

  it("answers not found for another organization's catalog", async () => {
    await expectDomainError(getModality(a, betaCatalog.modality.id), "NOT_FOUND");
    await expectDomainError(getService(a, betaCatalog.group.id), "NOT_FOUND");
    await expectDomainError(getLocation(a, betaCatalog.location.id), "NOT_FOUND");
    await expectDomainError(setServiceStatus(a, betaCatalog.group.id, "INACTIVE"), "NOT_FOUND");
    await expectDomainError(
      updateLocation(a, betaCatalog.location.id, { name: "Invadido" }),
      "NOT_FOUND",
    );
    expect((await getLocation(beta.context, betaCatalog.location.id)).name).toBe("Arena Leblon");
  });

  it("does not expose or change another organization's classes and enrollments", async () => {
    await expectDomainError(getClass(a, beta.classId), "NOT_FOUND");
    await expectDomainError(updateClass(a, beta.classId, { name: "x" }), "NOT_FOUND");
    await expectDomainError(setClassStatus(a, beta.classId, "ENDED"), "NOT_FOUND");
    await expectDomainError(generateClassLessons(a, beta.classId), "NOT_FOUND");
    await expectDomainError(enrollStudent(a, beta.classId, alpha.student.id), "NOT_FOUND");
    await expectDomainError(endEnrollment(a, beta.enrollmentId), "NOT_FOUND");
    expect(await listClassEnrollments(a, beta.classId)).toEqual([]);

    // Foreign student into an own class, or foreign service/location/teacher in a new class.
    await expectDomainError(enrollStudent(a, alpha.classId, beta.student.id), "VALIDATION_ERROR");
    await expectDomainError(
      createClass(a, {
        name: "Turma mista",
        serviceId: betaCatalog.group.id,
        locationId: alpha.catalog.location.id,
        teacherMembershipId: a.membershipId,
        capacity: 4,
        durationMinutes: 60,
        startDate: localDay(a, 1),
        schedules: [{ weekday: 4, startTime: "07:00" }],
      }),
      "VALIDATION_ERROR",
    );
    expect((await getClass(beta.context, beta.classId)).status).toBe("ACTIVE");
  });

  it("does not read or alter another organization's lessons", async () => {
    const target = beta.lesson.id;
    await expectDomainError(getLesson(a, target), "NOT_FOUND");
    await expectDomainError(cancelLesson(a, target), "NOT_FOUND");
    await expectDomainError(
      updateLesson(a, target, {
        locationId: alpha.catalog.location.id,
        teacherMembershipId: a.membershipId,
        date: localDay(a, 5),
        startTime: "10:00",
      }),
      "NOT_FOUND",
    );
    await expectDomainError(
      recordAttendance(a, target, [{ studentId: beta.student.id, attendance: "ABSENT" }]),
      "NOT_FOUND",
    );
    await expectDomainError(addLessonParticipant(a, target, alpha.student.id), "NOT_FOUND");
    await expectDomainError(
      scheduleMakeupLesson(a, target, { date: localDay(a, 5), startTime: "10:00" }),
      "NOT_FOUND",
    );

    await expectDomainError(
      createLesson(a, {
        serviceId: alpha.catalog.individual.id,
        locationId: alpha.catalog.location.id,
        teacherMembershipId: beta.context.membershipId,
        date: localDay(a, 3),
        startTime: "10:00",
        studentIds: [alpha.student.id],
      }),
      "VALIDATION_ERROR",
    );
    await expectDomainError(
      createLesson(a, {
        serviceId: alpha.catalog.individual.id,
        locationId: betaCatalog.location.id,
        teacherMembershipId: a.membershipId,
        date: localDay(a, 3),
        startTime: "10:00",
        studentIds: [alpha.student.id],
      }),
      "VALIDATION_ERROR",
    );
    await expectDomainError(
      checkAvailability(a, {
        teacherMembershipId: beta.context.membershipId,
        date: localDay(a, 3),
        startTime: "10:00",
        durationMinutes: 60,
      }),
      "VALIDATION_ERROR",
    );

    const untouched = await getLesson(beta.context, target);
    expect(untouched).toMatchObject({ status: "SCHEDULED", booked: 1 });
    expect(untouched.participants[0].attendance).toBeNull();
  });

  it("does not let schedules of one organization conflict with another", async () => {
    const lesson = await createLesson(a, {
      serviceId: alpha.catalog.individual.id,
      locationId: alpha.catalog.location.id,
      teacherMembershipId: a.membershipId,
      date: localDay(a, 2),
      startTime: "06:00",
      studentIds: [alpha.student.id],
    });
    const other = await createLesson(beta.context, {
      serviceId: betaCatalog.individual.id,
      locationId: betaCatalog.location.id,
      teacherMembershipId: beta.context.membershipId,
      date: localDay(a, 2),
      startTime: "06:00",
      studentIds: [beta.student.id],
    });
    expect(lesson.startsAt.getTime()).toBe(other.startsAt.getTime());
  });

  it("rejects malformed and unknown ids as not found", async () => {
    await expectDomainError(getStudent(a, "' OR 1=1 --"), "NOT_FOUND");
    await expectDomainError(getLesson(a, randomUUID()), "NOT_FOUND");
    await expectDomainError(getClass(a, "not-a-uuid"), "NOT_FOUND");
    expect(await prisma.student.count()).toBe(2);
  });
});
