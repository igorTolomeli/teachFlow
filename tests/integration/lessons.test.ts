import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/database/prisma";
import { createLocation } from "@/modules/catalog/catalog.service";
import { getAttendanceSummary, recordAttendance } from "@/modules/lessons/attendance.service";
import { checkAvailability, findFreeSlots } from "@/modules/lessons/availability.service";
import {
  addLessonParticipant,
  cancelLesson,
  cancelStudentBooking,
  completeLesson,
  createLesson,
  getLesson,
  listLessons,
  listStudentLessons,
  moveLessonParticipant,
  removeLessonParticipant,
  scheduleMakeupLesson,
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

describe("lessons and agenda", () => {
  let context: OrganizationContext;
  let catalog: Catalog;
  let tomorrow: string;

  beforeEach(async () => {
    context = await createTenant("Arena Aulas");
    catalog = await createCatalog(context);
    tomorrow = localDay(context, 1);
  });

  function individual(studentId: string, startTime: string, extra: Record<string, unknown> = {}) {
    return createLesson(context, {
      serviceId: catalog.individual.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: tomorrow,
      startTime,
      studentIds: [studentId],
      ...extra,
    });
  }

  function group(startTime: string, extra: Record<string, unknown> = {}) {
    return createLesson(context, {
      serviceId: catalog.group.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: tomorrow,
      startTime,
      ...extra,
    });
  }

  it("creates an individual lesson in the organization's time zone", async () => {
    const ana = await addStudent(context, "Ana");
    const lesson = await individual(ana.id, "07:00");
    expect(lesson).toMatchObject({
      kind: "INDIVIDUAL",
      format: "INDIVIDUAL",
      capacity: 1,
      status: "SCHEDULED",
      booked: 1,
      title: "Aula individual",
      modalityName: "Futevôlei",
      locationName: "Arena Leblon",
    });
    expect(lesson.endsAt.getTime() - lesson.startsAt.getTime()).toBe(60 * 60_000);
    expect(lesson.startsAt.toISOString().slice(11, 16)).toBe("10:00");

    await expectDomainError(
      createLesson(context, {
        serviceId: catalog.individual.id,
        locationId: catalog.location.id,
        teacherMembershipId: context.membershipId,
        date: tomorrow,
        startTime: "09:00",
      }),
      "VALIDATION_ERROR",
    );
  });

  it("creates a standalone group lesson with its own capacity and blocks overbooking", async () => {
    const students = await Promise.all(
      ["Bia", "Caio", "Duda"].map((name) => addStudent(context, name)),
    );
    await expectDomainError(
      group("18:00", { capacity: 2, studentIds: students.map((student) => student.id) }),
      "LESSON_FULL",
    );

    const lesson = await group("18:00", {
      capacity: 2,
      title: "Aulão de sábado",
      studentIds: [students[0].id],
    });
    expect(lesson).toMatchObject({
      kind: "GROUP",
      title: "Aulão de sábado",
      booked: 1,
      spotsLeft: 1,
    });

    await addLessonParticipant(context, lesson.id, students[1].id);
    await expectDomainError(
      addLessonParticipant(context, lesson.id, students[2].id),
      "LESSON_FULL",
    );
    await expectDomainError(
      addLessonParticipant(context, lesson.id, students[1].id),
      "ALREADY_BOOKED",
    );
  });

  it("blocks teacher, location and student conflicts", async () => {
    const ana = await addStudent(context, "Ana");
    const bruno = await addStudent(context, "Bruno");
    await individual(ana.id, "08:00");

    await expectDomainError(
      individual(bruno.id, "08:30", { locationId: catalog.otherLocation.id }),
      "TEACHER_CONFLICT",
    );

    const otherTeacher = await addTeacher(context, "Professora Carla");
    await expectDomainError(
      individual(bruno.id, "08:30", { teacherMembershipId: otherTeacher }),
      "LOCATION_CONFLICT",
    );
    await expectDomainError(
      individual(ana.id, "08:30", {
        teacherMembershipId: otherTeacher,
        locationId: catalog.otherLocation.id,
      }),
      "STUDENT_CONFLICT",
    );

    // Back-to-back lessons do not overlap.
    const next = await individual(bruno.id, "09:00");
    expect(next.status).toBe("SCHEDULED");

    // A location that accepts concurrent lessons (e.g. several courts) can be shared.
    const beach = await createLocation(context, { name: "Praia", allowsConcurrentLessons: "on" });
    await individual(ana.id, "10:00", { locationId: beach.id });
    const shared = await individual(bruno.id, "10:00", {
      locationId: beach.id,
      teacherMembershipId: otherTeacher,
    });
    expect(shared.locationId).toBe(beach.id);
  });

  it("serializes concurrent bookings of the same teacher time", async () => {
    const students = await Promise.all(
      ["E1", "E2", "E3", "E4"].map((name) => addStudent(context, name)),
    );
    const results = await Promise.allSettled(
      students.map((student, index) =>
        individual(student.id, "14:00", {
          locationId: index % 2 === 0 ? catalog.location.id : catalog.otherLocation.id,
        }),
      ),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(
      await prisma.lesson.count({
        where: { organizationId: context.organization.id, status: "SCHEDULED" },
      }),
    ).toBe(1);
  });

  it("never exceeds capacity under concurrent participant additions", async () => {
    const lesson = await group("19:00", { capacity: 2 });
    const students = await Promise.all(
      ["F1", "F2", "F3", "F4", "F5"].map((name) => addStudent(context, name)),
    );
    const results = await Promise.allSettled(
      students.map((student) => addLessonParticipant(context, lesson.id, student.id)),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(2);
    expect((await getLesson(context, lesson.id)).booked).toBe(2);
  });

  it("cancels, reschedules and creates a makeup keeping the history", async () => {
    const ana = await addStudent(context, "Ana");
    const bruno = await addStudent(context, "Bruno");
    const lesson = await individual(ana.id, "07:00");

    const moved = await updateLesson(context, lesson.id, {
      locationId: catalog.otherLocation.id,
      teacherMembershipId: context.membershipId,
      date: localDay(context, 2),
      startTime: "08:00",
      durationMinutes: 90,
      notes: "Remarcada a pedido do aluno",
    });
    expect(moved).toMatchObject({
      locationId: catalog.otherLocation.id,
      notes: "Remarcada a pedido do aluno",
    });
    expect(moved.endsAt.getTime() - moved.startsAt.getTime()).toBe(90 * 60_000);

    await individual(bruno.id, "08:00", { date: localDay(context, 3) });
    await expectDomainError(
      updateLesson(context, lesson.id, {
        locationId: catalog.location.id,
        teacherMembershipId: context.membershipId,
        date: localDay(context, 3),
        startTime: "08:30",
      }),
      "TEACHER_CONFLICT",
    );

    const canceled = await cancelLesson(context, lesson.id, { reason: "Chuva" });
    expect(canceled).toMatchObject({ status: "CANCELED", cancelReason: "Chuva" });
    expect(canceled.participants[0]).toMatchObject({ studentId: ana.id, status: "BOOKED" });
    await expectDomainError(cancelLesson(context, lesson.id), "LESSON_NOT_SCHEDULED");

    // The canceled slot is free again.
    const reuse = await individual(bruno.id, "08:00", { date: localDay(context, 2) });
    expect(reuse.status).toBe("SCHEDULED");

    const makeup = await scheduleMakeupLesson(context, lesson.id, {
      date: localDay(context, 4),
      startTime: "07:00",
    });
    expect(makeup).toMatchObject({ isMakeup: true, booked: 1, status: "SCHEDULED" });
    expect(makeup.makeupFor?.id).toBe(lesson.id);
    expect((await getLesson(context, lesson.id)).makeups.map((item) => item.id)).toEqual([
      makeup.id,
    ]);
    await expectDomainError(
      scheduleMakeupLesson(context, makeup.id, { date: localDay(context, 5), startTime: "07:00" }),
      "LESSON_NOT_CANCELED",
    );
  });

  it("moves a student between group lessons and cancels a single booking", async () => {
    const ana = await addStudent(context, "Ana");
    const bruno = await addStudent(context, "Bruno");
    const first = await group("18:00", { studentIds: [ana.id, bruno.id] });
    const second = await group("18:00", { date: localDay(context, 2) });

    const target = await moveLessonParticipant(context, {
      fromLessonId: first.id,
      toLessonId: second.id,
      studentId: ana.id,
    });
    expect(
      target.participants.filter((item) => item.status === "BOOKED").map((item) => item.studentId),
    ).toEqual([ana.id]);
    expect((await getLesson(context, first.id)).booked).toBe(1);

    const afterCancel = await cancelStudentBooking(context, {
      lessonId: first.id,
      studentId: bruno.id,
    });
    expect(afterCancel).toMatchObject({ status: "SCHEDULED", booked: 0 });

    const solo = await individual(bruno.id, "07:00", { date: localDay(context, 3) });
    const soloCanceled = await cancelStudentBooking(context, {
      lessonId: solo.id,
      studentId: bruno.id,
    });
    expect(soloCanceled.status).toBe("CANCELED");
  });

  it("lists the agenda by local period with filters", async () => {
    const ana = await addStudent(context, "Ana");
    await individual(ana.id, "07:00");
    const late = await group("22:00", { locationId: catalog.otherLocation.id });
    const canceled = await group("20:00");
    await cancelLesson(context, canceled.id);
    await group("07:00", { date: localDay(context, 3) });

    const day = await listLessons(context, { from: tomorrow, to: tomorrow });
    expect(day.map((lesson) => lesson.title)).toEqual([
      "Aula individual",
      "Aula coletiva",
      "Aula coletiva",
    ]);
    expect(day.at(-1)?.id).toBe(late.id);

    const byLocation = await listLessons(context, {
      from: tomorrow,
      to: tomorrow,
      locationId: catalog.otherLocation.id,
    });
    expect(byLocation.map((lesson) => lesson.id)).toEqual([late.id]);
    const onlyCanceled = await listLessons(context, {
      from: tomorrow,
      to: localDay(context, 7),
      status: "CANCELED",
    });
    expect(onlyCanceled.map((lesson) => lesson.id)).toEqual([canceled.id]);

    await expectDomainError(
      listLessons(context, { from: tomorrow, to: localDay(context, 90) }),
      "VALIDATION_ERROR",
    );
  });

  it("answers availability and free slots from the same agenda", async () => {
    const ana = await addStudent(context, "Ana");
    await individual(ana.id, "08:00");

    const busy = await checkAvailability(context, {
      teacherMembershipId: context.membershipId,
      date: tomorrow,
      startTime: "08:30",
      durationMinutes: 60,
    });
    expect(busy.available).toBe(false);
    expect(busy.conflicts[0].type).toBe("TEACHER");

    const free = await checkAvailability(context, {
      teacherMembershipId: context.membershipId,
      locationId: catalog.location.id,
      date: tomorrow,
      startTime: "09:00",
      durationMinutes: 60,
    });
    expect(free).toEqual({ available: true, conflicts: [] });

    const slots = await findFreeSlots(context, {
      teacherMembershipId: context.membershipId,
      from: tomorrow,
      to: tomorrow,
      durationMinutes: 60,
      dayStart: "07:00",
      dayEnd: "10:00",
      stepMinutes: 30,
    });
    const times = slots.map((slot) => slot.startsAt.toISOString().slice(11, 16));
    // 07:00 local = 10:00 UTC; 07:30–08:30 overlap the 08:00 lesson.
    expect(times).toEqual(["10:00", "12:00"]);
  });
});

describe("attendance", () => {
  let context: OrganizationContext;
  let catalog: Catalog;

  beforeEach(async () => {
    context = await createTenant("Arena Presença");
    catalog = await createCatalog(context);
  });

  function pastGroup(studentIds: string[], daysAgo = 1) {
    return createLesson(context, {
      serviceId: catalog.group.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: localDay(context, -daysAgo),
      startTime: "18:00",
      studentIds,
    });
  }

  it("records and edits attendance once per student and lesson", async () => {
    const ana = await addStudent(context, "Ana");
    const bruno = await addStudent(context, "Bruno");
    const lesson = await pastGroup([ana.id, bruno.id]);

    const recorded = await recordAttendance(context, lesson.id, [
      { studentId: ana.id, attendance: "PRESENT" },
      { studentId: bruno.id, attendance: "ABSENT" },
    ]);
    expect(recorded.participants.map((item) => [item.studentName, item.attendance])).toEqual([
      ["Ana", "PRESENT"],
      ["Bruno", "ABSENT"],
    ]);

    const edited = await recordAttendance(context, lesson.id, [
      { studentId: bruno.id, attendance: "EXCUSED" },
    ]);
    expect(edited.participants.find((item) => item.studentId === bruno.id)?.attendance).toBe(
      "EXCUSED",
    );
    expect(
      await prisma.lessonParticipant.count({ where: { lessonId: lesson.id, studentId: bruno.id } }),
    ).toBe(1);

    await expectDomainError(
      recordAttendance(context, lesson.id, [
        { studentId: ana.id, attendance: "PRESENT" },
        { studentId: ana.id, attendance: "ABSENT" },
      ]),
      "VALIDATION_ERROR",
    );

    const completed = await completeLesson(context, lesson.id);
    expect(completed.status).toBe("COMPLETED");
    await expectDomainError(
      removeLessonParticipant(context, lesson.id, ana.id),
      "LESSON_NOT_SCHEDULED",
    );
  });

  it("only accepts students booked in that lesson, after it starts and if not canceled", async () => {
    const ana = await addStudent(context, "Ana");
    const outsider = await addStudent(context, "Fora da aula");
    const lesson = await pastGroup([ana.id]);
    await expectDomainError(
      recordAttendance(context, lesson.id, [{ studentId: outsider.id, attendance: "PRESENT" }]),
      "VALIDATION_ERROR",
    );

    const future = await createLesson(context, {
      serviceId: catalog.group.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: localDay(context, 1),
      startTime: "18:00",
      studentIds: [ana.id],
    });
    await expectDomainError(
      recordAttendance(context, future.id, [{ studentId: ana.id, attendance: "PRESENT" }]),
      "LESSON_NOT_STARTED",
    );
    await expectDomainError(completeLesson(context, future.id), "LESSON_NOT_STARTED");

    const canceled = await pastGroup([ana.id], 2);
    await cancelLesson(context, canceled.id);
    await expectDomainError(
      recordAttendance(context, canceled.id, [{ studentId: ana.id, attendance: "PRESENT" }]),
      "LESSON_CANCELED",
    );
  });

  it("computes attendance rate and history per student", async () => {
    const ana = await addStudent(context, "Ana");
    const first = await pastGroup([ana.id], 3);
    const second = await pastGroup([ana.id], 2);
    await pastGroup([ana.id], 1);
    await recordAttendance(context, first.id, [{ studentId: ana.id, attendance: "PRESENT" }]);
    await recordAttendance(context, second.id, [{ studentId: ana.id, attendance: "ABSENT" }]);

    expect(await getAttendanceSummary(context, { studentId: ana.id })).toEqual({
      present: 1,
      absent: 1,
      excused: 0,
      unrecorded: 1,
      total: 3,
      rate: 50,
    });
    const lastTwoDays = await getAttendanceSummary(context, {
      studentId: ana.id,
      from: localDay(context, -2),
      to: localDay(context, 0),
    });
    expect(lastTwoDays).toMatchObject({ absent: 1, unrecorded: 1, total: 2, rate: 0 });

    const history = await listStudentLessons(context, ana.id);
    expect(history.map((item) => item.attendance)).toEqual([null, "ABSENT", "PRESENT"]);

    const future = await createLesson(context, {
      serviceId: catalog.group.id,
      locationId: catalog.location.id,
      teacherMembershipId: context.membershipId,
      date: localDay(context, 1),
      startTime: "18:00",
      studentIds: [ana.id],
    });
    const all = await listStudentLessons(context, ana.id, { limit: 2 });
    expect(all[0].lesson.id).toBe(future.id);
    expect(all).toHaveLength(2);
    const past = await listStudentLessons(context, ana.id, { before: new Date() });
    expect(past.map((item) => item.lesson.id)).not.toContain(future.id);
    expect(past.map((item) => item.attendance)).toEqual([null, "ABSENT", "PRESENT"]);
  });
});
