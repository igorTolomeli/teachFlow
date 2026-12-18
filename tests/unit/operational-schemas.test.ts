import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { serviceInputSchema } from "@/modules/catalog/catalog.schemas";
import { classInputSchema } from "@/modules/classes/class.schemas";
import {
  attendanceEntriesSchema,
  createLessonSchema,
  lessonRangeSchema,
} from "@/modules/lessons/lesson.schemas";
import { studentFilterSchema, studentInputSchema } from "@/modules/students/student.schemas";

function fieldsOf(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((issue) => issue.path[0]) ?? [];
}

describe("serviceInputSchema", () => {
  const base = { modalityId: randomUUID(), name: "Aula coletiva", durationMinutes: "60" };

  it("stores the price as integer cents", () => {
    const parsed = serviceInputSchema.parse({
      ...base,
      format: "GROUP",
      capacity: "8",
      price: "89,90",
    });
    expect(parsed).toMatchObject({ price: 8990, capacity: 8, durationMinutes: 60 });
  });

  it("forces capacity 1 for individual services", () => {
    const parsed = serviceInputSchema.parse({
      ...base,
      format: "INDIVIDUAL",
      capacity: "6",
      price: 15000,
    });
    expect(parsed.capacity).toBe(1);
  });

  it("requires at least 2 spots for group services", () => {
    const result = serviceInputSchema.safeParse({
      ...base,
      format: "GROUP",
      capacity: "1",
      price: "10",
    });
    expect(fieldsOf(result)).toContain("capacity");
  });

  it("rejects invalid prices and durations", () => {
    expect(
      fieldsOf(serviceInputSchema.safeParse({ ...base, format: "INDIVIDUAL", price: "-5" })),
    ).toContain("price");
    expect(
      fieldsOf(serviceInputSchema.safeParse({ ...base, format: "INDIVIDUAL", price: 10.5 })),
    ).toContain("price");
    expect(
      fieldsOf(
        serviceInputSchema.safeParse({
          ...base,
          durationMinutes: "2",
          format: "INDIVIDUAL",
          price: "1",
        }),
      ),
    ).toContain("durationMinutes");
  });
});

describe("studentInputSchema", () => {
  it("normalizes phone and e-mail and turns blanks into null", () => {
    const parsed = studentInputSchema.parse({
      name: "  Ana Souza ",
      phone: "(21) 98765-4321",
      email: "Ana@Example.com",
      birthDate: "",
      notes: "  ",
    });
    expect(parsed).toEqual({
      name: "Ana Souza",
      phone: "+5521987654321",
      email: "ana@example.com",
      birthDate: null,
      notes: null,
    });
  });

  it("rejects invalid phone, e-mail and birth date", () => {
    const result = studentInputSchema.safeParse({
      name: "Ana",
      phone: "123",
      email: "nope",
      birthDate: "2026-02-30",
    });
    expect(fieldsOf(result)).toEqual(expect.arrayContaining(["phone", "email", "birthDate"]));
  });

  it("falls back to active students for unknown status filters", () => {
    expect(studentFilterSchema.parse({ status: "whatever" }).status).toBe("ACTIVE");
    expect(studentFilterSchema.parse({ query: "  " }).query).toBeUndefined();
  });
});

describe("classInputSchema", () => {
  const base = {
    name: "Turma iniciante",
    serviceId: randomUUID(),
    locationId: randomUUID(),
    teacherMembershipId: randomUUID(),
    capacity: "8",
    durationMinutes: "60",
    startDate: "2026-12-21",
  };

  it("parses weekdays and times into minutes", () => {
    const parsed = classInputSchema.parse({
      ...base,
      schedules: [
        { weekday: "1", startTime: "18:00" },
        { weekday: 3, startTime: "18:00" },
      ],
    });
    expect(parsed.schedules).toEqual([
      { weekday: 1, startTime: 1080 },
      { weekday: 3, startTime: 1080 },
    ]);
    expect(parsed.endDate).toBeNull();
  });

  it("rejects end before start, no weekday, overlapping slots and lessons crossing midnight", () => {
    const slot = { weekday: 1, startTime: "18:00" };
    expect(
      fieldsOf(classInputSchema.safeParse({ ...base, endDate: "2026-12-01", schedules: [slot] })),
    ).toContain("endDate");
    expect(fieldsOf(classInputSchema.safeParse({ ...base, schedules: [] }))).toContain("schedules");
    expect(
      fieldsOf(
        classInputSchema.safeParse({
          ...base,
          schedules: [slot, { weekday: 1, startTime: "18:30" }],
        }),
      ),
    ).toContain("schedules");
    expect(
      fieldsOf(
        classInputSchema.safeParse({ ...base, schedules: [{ weekday: 2, startTime: "23:30" }] }),
      ),
    ).toContain("schedules");
  });
});

describe("lesson schemas", () => {
  it("accepts a single student id from a form and removes duplicates", () => {
    const id = randomUUID();
    const parsed = createLessonSchema.parse({
      serviceId: randomUUID(),
      locationId: randomUUID(),
      teacherMembershipId: randomUUID(),
      date: "2026-12-21",
      startTime: "07:30",
      studentIds: [id, id],
    });
    expect(parsed).toMatchObject({ startTime: 450, durationMinutes: null, studentIds: [id] });
  });

  it("rejects inverted periods and unknown statuses", () => {
    expect(
      fieldsOf(lessonRangeSchema.safeParse({ from: "2026-12-20", to: "2026-12-10" })),
    ).toContain("to");
    expect(
      lessonRangeSchema.safeParse({ from: "2026-12-01", to: "2026-12-10", status: "DONE" }).success,
    ).toBe(false);
  });

  it("validates attendance entries", () => {
    expect(
      attendanceEntriesSchema.safeParse([{ studentId: randomUUID(), attendance: "PRESENT" }])
        .success,
    ).toBe(true);
    expect(
      attendanceEntriesSchema.safeParse([{ studentId: randomUUID(), attendance: "LATE" }]).success,
    ).toBe(false);
    expect(attendanceEntriesSchema.safeParse([]).success).toBe(false);
  });
});
