import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/database/prisma";
import { weekdayOf } from "@/lib/local-time";
import {
  createClass,
  deactivateStudent,
  endEnrollment,
  enrollStudent,
  generateClassLessons,
  getClass,
  listClassEnrollments,
  listStudentEnrollments,
  setClassStatus,
  updateClass,
} from "@/modules/classes/class.service";
import { recordAttendance } from "@/modules/lessons/attendance.service";
import {
  cancelLesson,
  createLesson,
  getLesson,
  listLessons,
  listStudentLessons,
  updateLesson,
} from "@/modules/lessons/lesson.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import {
  addStudent,
  addTeacher,
  createCatalog,
  createTenant,
  expectDomainError,
  localDay,
} from "./fixtures";

type Catalog = Awaited<ReturnType<typeof createCatalog>>;

describe("classes, recurrence and enrollments", () => {
  let context: OrganizationContext;
  let catalog: Catalog;

  beforeEach(async () => {
    context = await createTenant("Arena Turmas");
    catalog = await createCatalog(context);
  });

  /** Two weeks (days 1–14) on Mondays and Wednesdays: exactly 4 occurrences. */
  function classInput(extra: Record<string, unknown> = {}) {
    return {
      name: "Iniciantes",
      serviceId: catalog.group.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      capacity: 4,
      durationMinutes: 60,
      startDate: localDay(context, 1),
      endDate: localDay(context, 14),
      schedules: [
        { weekday: 1, startTime: "18:00" },
        { weekday: 3, startTime: "18:00" },
      ],
      ...extra,
    };
  }

  function classLessons(classId: string) {
    return listLessons(context, { from: localDay(context, 0), to: localDay(context, 30), classId });
  }

  it("creates a class and generates real lessons idempotently", async () => {
    const { classId, generation } = await createClass(context, classInput());
    expect(generation).toMatchObject({
      created: 4,
      skipped: [],
      generatedUntil: localDay(context, 14),
    });

    const lessons = await classLessons(classId);
    expect(lessons).toHaveLength(4);
    for (const lesson of lessons) {
      expect(lesson).toMatchObject({
        kind: "CLASS",
        title: "Iniciantes",
        capacity: 4,
        status: "SCHEDULED",
      });
      expect(lesson.occurrenceStartsAt?.getTime()).toBe(lesson.startsAt.getTime());
      expect(lesson.startsAt.toISOString().slice(11, 16)).toBe("21:00");
    }

    const again = await generateClassLessons(context, classId);
    expect(again.created).toBe(0);
    await Promise.all([
      generateClassLessons(context, classId),
      generateClassLessons(context, classId),
    ]);
    expect(await prisma.lesson.count({ where: { classId } })).toBe(4);

    const summary = await getClass(context, classId);
    expect(summary).toMatchObject({
      enrolled: 0,
      spotsLeft: 4,
      scheduleLabel: "Seg 18:00 · Qua 18:00",
    });
  });

  it("supports recurring individual lessons as a class with capacity 1", async () => {
    await expectDomainError(
      createClass(context, classInput({ serviceId: catalog.individual.id, capacity: 3 })),
      "VALIDATION_ERROR",
    );
    const { classId } = await createClass(
      context,
      classInput({ name: "Ana — individual", serviceId: catalog.individual.id, capacity: 1 }),
    );
    const ana = await addStudent(context, "Ana");
    const enrollment = await enrollStudent(context, classId, ana.id);
    expect(enrollment.booked).toBe(4);
    const bruno = await addStudent(context, "Bruno");
    await expectDomainError(enrollStudent(context, classId, bruno.id), "CLASS_FULL");
  });

  it("enrolls students into future lessons, blocks duplicates and overflow", async () => {
    const { classId } = await createClass(context, classInput({ capacity: 2 }));
    const [ana, bruno, caio] = await Promise.all(
      ["Ana", "Bruno", "Caio"].map((name) => addStudent(context, name)),
    );

    const first = await enrollStudent(context, classId, ana.id);
    expect(first).toMatchObject({ booked: 4, skipped: [] });
    await expectDomainError(enrollStudent(context, classId, ana.id), "ALREADY_ENROLLED");
    await enrollStudent(context, classId, bruno.id);
    await expectDomainError(enrollStudent(context, classId, caio.id), "CLASS_FULL");

    const lessons = await classLessons(classId);
    expect(lessons.every((lesson) => lesson.booked === 2 && lesson.spotsLeft === 0)).toBe(true);
    expect((await getClass(context, classId)).spotsLeft).toBe(0);
  });

  it("never exceeds class capacity under concurrent enrollments", async () => {
    const { classId } = await createClass(context, classInput({ capacity: 2 }));
    const students = await Promise.all(
      ["G1", "G2", "G3", "G4", "G5"].map((name) => addStudent(context, name)),
    );
    const results = await Promise.allSettled(
      students.map((student) => enrollStudent(context, classId, student.id)),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(2);
    expect(await prisma.classEnrollment.count({ where: { classId, status: "ACTIVE" } })).toBe(2);
    const lessons = await classLessons(classId);
    expect(lessons.every((lesson) => lesson.booked === 2)).toBe(true);
  });

  it("ends an enrollment keeping its history and frees the future spots", async () => {
    const { classId } = await createClass(context, classInput());
    const ana = await addStudent(context, "Ana");
    const { enrollmentId } = await enrollStudent(context, classId, ana.id);

    const ended = await endEnrollment(context, enrollmentId, { reason: "Mudou de horário" });
    expect(ended.freedLessons).toBe(4);
    await expectDomainError(endEnrollment(context, enrollmentId), "ENROLLMENT_ENDED");

    const [history] = await listClassEnrollments(context, classId);
    expect(history).toMatchObject({
      studentId: ana.id,
      status: "ENDED",
      endReason: "Mudou de horário",
      endDate: localDay(context, 0),
    });
    expect((await classLessons(classId)).every((lesson) => lesson.booked === 0)).toBe(true);
    expect(
      (await listStudentLessons(context, ana.id)).every(
        (item) => item.participationStatus === "CANCELED",
      ),
    ).toBe(true);

    // A new enrollment is a new record; the old one stays in the history.
    await enrollStudent(context, classId, ana.id);
    const enrollments = await listStudentEnrollments(context, ana.id);
    expect(enrollments.map((item) => item.status)).toEqual(["ACTIVE", "ENDED"]);
  });

  it("skips occurrences that collide with the teacher and leaves out busy students", async () => {
    const ana = await addStudent(context, "Ana");
    const bruno = await addStudent(context, "Bruno");
    const days = [...Array(14).keys()].map((index) => localDay(context, index + 1));
    const firstMonday = days.find((day) => weekdayOf(day) === 1);
    const firstWednesday = days.find((day) => weekdayOf(day) === 3);
    if (!firstMonday || !firstWednesday) throw new Error("período sem segunda ou quarta");

    await createLesson(context, {
      serviceId: catalog.individual.id,
      locationId: catalog.otherLocation.id,
      teacherMembershipId: context.membershipId,
      date: firstMonday,
      startTime: "18:30",
      studentIds: [ana.id],
    });
    const otherTeacher = await addTeacher(context, "Professora Carla");
    await createLesson(context, {
      serviceId: catalog.individual.id,
      locationId: catalog.otherLocation.id,
      teacherMembershipId: otherTeacher,
      date: firstWednesday,
      startTime: "17:30",
      studentIds: [bruno.id],
    });

    const { classId, generation } = await createClass(context, classInput());
    expect(generation.created).toBe(3);
    expect(generation.skipped).toHaveLength(1);
    expect(generation.skipped[0].reason).toContain("professor");

    const enrollment = await enrollStudent(context, classId, bruno.id);
    expect(enrollment.booked).toBe(2);
    expect(enrollment.skipped).toHaveLength(1);
    expect(enrollment.skipped[0].reason).toContain("Bruno");

    const resync = await updateClass(context, classId, classInput());
    expect(resync.generation.created).toBe(3);
    expect(resync.generation.studentsLeftOut).toHaveLength(1);
    expect(resync.generation.studentsLeftOut[0].reason).toContain("Bruno");
  });

  it("re-syncs future occurrences on schedule change without touching history", async () => {
    const { classId } = await createClass(context, classInput());
    const ana = await addStudent(context, "Ana");
    await enrollStudent(context, classId, ana.id);
    const [first, second] = await classLessons(classId);

    const moved = await updateLesson(context, first.id, {
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: first.startsAt.toISOString().slice(0, 10),
      startTime: "07:00",
    });
    expect(moved.manuallyModified).toBe(true);
    await cancelLesson(context, second.id, { reason: "Feriado" });

    const result = await updateClass(
      context,
      classId,
      classInput({
        capacity: 6,
        schedules: [
          { weekday: 1, startTime: "19:00" },
          { weekday: 3, startTime: "19:00" },
        ],
      }),
    );
    expect(result.removed).toBe(2);
    expect(result.generation.created).toBe(4);

    const lessons = await classLessons(classId);
    expect(lessons).toHaveLength(6);
    expect((await getLesson(context, first.id)).status).toBe("SCHEDULED");
    expect((await getLesson(context, second.id)).status).toBe("CANCELED");
    const regenerated = lessons.filter(
      (lesson) => !lesson.manuallyModified && lesson.status === "SCHEDULED",
    );
    expect(regenerated).toHaveLength(4);
    for (const lesson of regenerated) {
      expect(lesson.startsAt.toISOString().slice(11, 16)).toBe("22:00");
      expect(lesson).toMatchObject({ capacity: 6, booked: 1 });
    }

    await expectDomainError(
      updateClass(context, classId, classInput({ capacity: 0 })),
      "VALIDATION_ERROR",
    );
  });

  it("pauses, resumes and ends a class", async () => {
    const { classId } = await createClass(context, classInput());
    const ana = await addStudent(context, "Ana");
    await enrollStudent(context, classId, ana.id);

    const paused = await setClassStatus(context, classId, "INACTIVE");
    expect(paused.removed).toBe(4);
    expect(await classLessons(classId)).toHaveLength(0);
    await expectDomainError(enrollStudent(context, classId, ana.id), "CLASS_NOT_ACTIVE");

    const resumed = await setClassStatus(context, classId, "ACTIVE");
    expect(resumed.generation?.created).toBe(4);
    expect((await classLessons(classId)).every((lesson) => lesson.booked === 1)).toBe(true);

    await setClassStatus(context, classId, "ENDED");
    expect(await classLessons(classId)).toHaveLength(0);
    const [enrollment] = await listClassEnrollments(context, classId);
    expect(enrollment.status).toBe("ENDED");
    expect((await getClass(context, classId)).status).toBe("ENDED");
    await expectDomainError(setClassStatus(context, classId, "ACTIVE"), "CLASS_ENDED");
    await expectDomainError(updateClass(context, classId, classInput()), "CLASS_ENDED");
  });

  it("deactivates a student: ends enrollments and future bookings, keeps attendance", async () => {
    const { classId } = await createClass(context, classInput());
    const ana = await addStudent(context, "Ana");
    await enrollStudent(context, classId, ana.id);
    const past = await createLesson(context, {
      serviceId: catalog.group.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: localDay(context, -1),
      startTime: "18:00",
      studentIds: [ana.id],
    });
    await recordAttendance(context, past.id, [{ studentId: ana.id, attendance: "PRESENT" }]);

    const result = await deactivateStudent(context, ana.id);
    expect(result).toEqual({ endedEnrollments: 1, freedLessons: 4 });
    expect((await listStudentEnrollments(context, ana.id))[0].status).toBe("ENDED");
    expect((await getLesson(context, past.id)).participants[0]).toMatchObject({
      status: "BOOKED",
      attendance: "PRESENT",
    });
    await expectDomainError(enrollStudent(context, classId, ana.id), "VALIDATION_ERROR");
  });
});
